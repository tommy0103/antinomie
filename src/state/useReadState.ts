import { reactive, ref, watch } from 'vue'
import type { Section } from '../core/types'
import { prefs, type FoldMode } from './usePrefs'

/**
 * Reading state.
 *
 * The thing most worth defending in this product. Facets, folding and
 * typography can all be replaced by the free sentence "just have the agent
 * summarise it" — reading state cannot. A summary is one-shot, lossy, and does
 * not remember where you stopped. A document revisited over weeks needs to
 * become markable and resumable itself.
 */

export type ReadStatus = 'unread' | 'read' | 'skipped'

interface DocState {
  status: Record<string, ReadStatus>
  collapsed: Record<string, boolean>
  checked: Record<string, boolean>
  lastSectionId: string | null
  /** Tracked automatically: the furthest section reached. Prose documents derive
   * progress from this rather than from manual marks. */
  furthestId: string | null
  /** Exact scroll offset, so resuming lands on the line you left, not the top of the section */
  lastScrollTop: number
}

const VERSION = 'v1'
const keyFor = (docId: string) => `antinomie:doc:${docId}:${VERSION}`

function emptyState(): DocState {
  return { status: {}, collapsed: {}, checked: {}, lastSectionId: null, furthestId: null, lastScrollTop: 0 }
}

const currentDocId = ref<string>('')
const state = reactive<DocState>(emptyState())

function persist(): void {
  if (!currentDocId.value) return
  try {
    localStorage.setItem(keyFor(currentDocId.value), JSON.stringify(state))
  } catch {
    /* Private mode throws on write; ignore */
  }
}

watch(() => JSON.stringify(state), persist)

/** Resolved fold granularity: 'auto' is already resolved by the caller from the document shape */
export type ResolvedFold = Exclude<FoldMode, 'auto'>

let activeFold: ResolvedFold = 'all'

/** Default collapsed state for a section under the current granularity */
function defaultCollapsed(isTopLevel: boolean): boolean {
  switch (activeFold) {
    case 'all':
      // Collapsed by default — outline as document. Expanding a top-level section
      // should reveal its children already open.
      return isTopLevel
    case 'sections':
      return !isTopLevel
    case 'none':
      return false
  }
}

/**
 * Switch documents. Restores the saved state and fills in defaults for sections
 * the save does not know about, so that regenerating a document with extra
 * sections does not invalidate the reading state wholesale.
 */
/**
 * Whether the reader has done anything in this document yet.
 *
 * Used to decide if a late verdict may still change the fold. Re-folding a
 * document someone has started reading throws away their position for a
 * cosmetic gain — the same trade that killed paragraph pacing.
 */
let interacted = false

export function hasInteracted(): boolean {
  return interacted
}

export function switchDocument(
  docId: string,
  sections: Section[],
  flat: Section[],
  foldMode: ResolvedFold,
): void {
  currentDocId.value = docId
  activeFold = foldMode
  interacted = false

  let restored = emptyState()
  try {
    const stored = localStorage.getItem(keyFor(docId))
    if (stored) restored = { ...emptyState(), ...(JSON.parse(stored) as Partial<DocState>) }
  } catch {
    /* A corrupt save is treated as none */
  }

  const topLevel = new Set(sections.map((s) => s.id))
  const collapsed: Record<string, boolean> = {}
  for (const s of flat) {
    collapsed[s.id] = restored.collapsed[s.id] ?? defaultCollapsed(topLevel.has(s.id))
  }

  Object.assign(state, {
    status: restored.status,
    collapsed,
    checked: restored.checked,
    lastSectionId: restored.lastSectionId,
    furthestId: restored.furthestId ?? null,
    lastScrollTop: restored.lastScrollTop ?? 0,
  })
}

/**
 * Track reading position automatically.
 *
 * Prose documents have no per-section marks ("skip this argument" does not
 * parse), but still need to know how far you got — a 33-minute document is
 * necessarily read across sittings. So progress is derived from scroll
 * position, and only ever moves forward: flipping back to check a reference
 * should not roll it back.
 */
export function notePosition(sections: Section[], visibleSectionId: string | null, scrollTop: number): void {
  // A few pixels is layout settling; past that the reader is reading
  if (scrollTop > 40) interacted = true
  state.lastScrollTop = scrollTop
  if (!visibleSectionId) return
  const at = sections.findIndex((s) => s.id === visibleSectionId)
  const furthest = sections.findIndex((s) => s.id === state.furthestId)
  if (at > furthest) state.furthestId = visibleSectionId
}

export function furthestSection(sections: Section[]): Section | null {
  return sections.find((s) => s.id === state.furthestId) ?? null
}

export function lastScrollTop(): number {
  return state.lastScrollTop
}

export function statusOf(id: string): ReadStatus {
  return state.status[id] ?? 'unread'
}

export function setStatus(id: string, status: ReadStatus): void {
  interacted = true
  if (status === 'unread') delete state.status[id]
  else state.status[id] = status

  if (status === 'read' && prefs.autoCollapseRead) state.collapsed[id] = true
  if (status === 'unread') state.lastSectionId = id
}

/** unread → read → skipped → unread */
export function cycleStatus(id: string): ReadStatus {
  const next: ReadStatus = statusOf(id) === 'unread' ? 'read' : statusOf(id) === 'read' ? 'skipped' : 'unread'
  setStatus(id, next)
  return next
}

export function isCollapsed(id: string): boolean {
  return state.collapsed[id] ?? true
}

export function setCollapsed(id: string, value: boolean): void {
  state.collapsed[id] = value
}

export function toggleCollapse(id: string): boolean {
  interacted = true
  const next = !isCollapsed(id)
  state.collapsed[id] = next
  return next
}

export function setAllCollapsed(flat: Section[], sections: Section[], value: boolean): void {
  const topLevel = new Set(sections.map((s) => s.id))
  for (const s of flat) {
    // Expanding opens children too; collapsing only folds the top level, so the
    // inside stays intact once reopened
    state.collapsed[s.id] = value ? topLevel.has(s.id) : false
  }
}

/** Expand a section and every ancestor up to the root — for search hits and outline jumps */
export function revealSection(section: Section, flat: Section[]): void {
  state.collapsed[section.id] = false
  for (const candidate of flat) {
    if (candidate.startLine <= section.startLine && candidate.endLine >= section.endLine) {
      state.collapsed[candidate.id] = false
    }
  }
}

export function isChecked(itemId: string): boolean {
  return state.checked[itemId] ?? false
}

export function toggleChecked(itemId: string): void {
  interacted = true
  if (state.checked[itemId]) delete state.checked[itemId]
  else state.checked[itemId] = true
}

export function checkedCount(): number {
  return Object.keys(state.checked).length
}

export function rememberPosition(sectionId: string | null): void {
  state.lastSectionId = sectionId
}

export function lastPosition(): string | null {
  return state.lastSectionId
}

export interface Progress {
  read: number
  skipped: number
  total: number
  /** read + skipped, i.e. "dealt with" */
  settled: number
  ratio: number
}

export function progressOf(sections: Section[]): Progress {
  let read = 0
  let skipped = 0
  for (const s of sections) {
    const status = statusOf(s.id)
    if (status === 'read') read++
    else if (status === 'skipped') skipped++
  }
  const total = sections.length
  const settled = read + skipped
  return { read, skipped, total, settled, ratio: total ? settled / total : 0 }
}

/** Progress derived from the furthest point reached, for documents without manual marks */
export function furthestProgress(sections: Section[]): Progress {
  const at = sections.findIndex((s) => s.id === state.furthestId)
  const settled = at + 1
  return {
    read: settled,
    skipped: 0,
    total: sections.length,
    settled,
    ratio: sections.length ? settled / sections.length : 0,
  }
}

/** First unhandled section, for "resume" */
export function firstUnsettled(sections: Section[]): Section | null {
  return sections.find((s) => statusOf(s.id) === 'unread') ?? null
}

export function resetDocument(sections: Section[], flat: Section[]): void {
  state.status = {}
  state.checked = {}
  state.lastSectionId = null
  state.furthestId = null
  state.lastScrollTop = 0
  const topLevel = new Set(sections.map((s) => s.id))
  for (const s of flat) state.collapsed[s.id] = defaultCollapsed(topLevel.has(s.id))
}

export const readingState = state
