import { reactive, ref, watch } from 'vue'
import type { Section } from '../core/types'
import { prefs, type FoldMode } from './usePrefs'

/**
 * 阅读状态。
 *
 * 这是整个产品最该守住的东西。分面、折叠、排版都可以被「让 agent 总结一下」
 * 这句免费的话替代掉，唯独状态不行——摘要是一次性的、有损的、不记得你读到哪。
 * 一份需要在几周里被反复回访的文档，需要的是它本身变得可标记、可续读。
 */

export type ReadStatus = 'unread' | 'read' | 'skipped'

interface DocState {
  status: Record<string, ReadStatus>
  collapsed: Record<string, boolean>
  checked: Record<string, boolean>
  lastSectionId: string | null
  /** 自动记录：读到过的最远的那一节。论证型文档靠它算进度，不靠手动标记。 */
  furthestId: string | null
  /** 精确滚动位置，用于「回到你刚才那一行」而不是「回到那一节的开头」 */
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
    /* 隐私模式下写入会抛，忽略 */
  }
}

watch(() => JSON.stringify(state), persist)

/** 已解析的折叠粒度：'auto' 在调用方就被文档形态解掉了 */
export type ResolvedFold = Exclude<FoldMode, 'auto'>

let activeFold: ResolvedFold = 'all'

/** 按当前折叠粒度算出某一节的默认折叠态 */
function defaultCollapsed(isTopLevel: boolean): boolean {
  switch (activeFold) {
    case 'all':
      // 「默认不展开」——大纲即文档。展开一个大节时，它内部的小节应当是展开的。
      return isTopLevel
    case 'sections':
      return !isTopLevel
    case 'none':
      return false
  }
}

/**
 * 切换文档。会把存档读回来，并为存档里没有的节补上默认折叠态——
 * 这样文档被 agent 重新生成、多出几节时，已有的阅读状态不会整体失效。
 */
export function switchDocument(
  docId: string,
  sections: Section[],
  flat: Section[],
  foldMode: ResolvedFold,
): void {
  currentDocId.value = docId
  activeFold = foldMode

  let restored = emptyState()
  try {
    const stored = localStorage.getItem(keyFor(docId))
    if (stored) restored = { ...emptyState(), ...(JSON.parse(stored) as Partial<DocState>) }
  } catch {
    /* 存档损坏就当没有 */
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
 * 自动记录阅读位置。
 *
 * 论证型文档不做每节三态标记（「跳过一段论证」讲不通），但仍然需要知道读到哪——
 * 33 分钟的文档必然跨多次阅读。所以这里由滚动位置推进度：只前进不后退，
 * 往回翻查引用不该让进度倒退。
 */
export function notePosition(sections: Section[], visibleSectionId: string | null, scrollTop: number): void {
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
  if (status === 'unread') delete state.status[id]
  else state.status[id] = status

  if (status === 'read' && prefs.autoCollapseRead) state.collapsed[id] = true
  if (status === 'unread') state.lastSectionId = id
}

/** 未读 → 已读 → 跳过 → 未读 */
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
  const next = !isCollapsed(id)
  state.collapsed[id] = next
  return next
}

export function setAllCollapsed(flat: Section[], sections: Section[], value: boolean): void {
  const topLevel = new Set(sections.map((s) => s.id))
  for (const s of flat) {
    // 全部展开时连子节一起展开；全部折叠只折顶层，展开后内部仍是完整的
    state.collapsed[s.id] = value ? topLevel.has(s.id) : false
  }
}

/** 展开某一节以及它到根的全部祖先，用于搜索命中与大纲跳转 */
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
  /** 已读 + 跳过，即「处理过的」 */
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

/** 由「读到过的最远处」算出的进度，供不做手动标记的文档使用 */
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

/** 第一个未处理的节，用于「继续上次」 */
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
