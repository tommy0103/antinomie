import { computed, ref, watch } from 'vue'
import { buildCrossRefs, type CrossRef } from '../core/crossrefs'
import { glossaryIndex } from '../core/glossary'
import type { Section } from '../core/types'
import { can, docStructure, refNotation } from './useDocument'
import { revealSection } from './useReadState'
import { cursorId, focusMode, scrollToSection, visibleId } from './useUi'

/**
 * UI state for in-document references.
 *
 * Core claim: **reaching `§4.1`, or reaching the word "override", should not
 * force you to leave your current position.**
 *
 * Two triggers are merged here because they are one need:
 *   - `§4.1` is an **explicit reference**; the author is pointing
 *   - `override` is an **implicit reference**; the author assumes you remember
 *     it was defined in §5.6
 *
 * The implicit kind is harder — you are not even sure the word was ever
 * defined. Both resolve to the same thing (a Section), so they share one hover
 * preview and one return stack.
 *
 * "I keep having to re-read" in a design document is usually not wandering
 * attention but references forcing the issue: you went back deliberately, at
 * the cost of your position. Hence **preview in place** comes first.
 */

// Gated for the same reason as facets: without this the §N decoration appeared
// regardless of the verdict, so turning the capability off changed the panel and
// nothing else
export const crossrefs = computed(() => {
  const parsed = docStructure.value
  if (!parsed || !can('crossrefs')) return null
  return buildCrossRefs(parsed, refNotation.value)
})

/**
 * Re-exported rather than recomputed. There was a second `buildGlossary` call
 * here, which was harmless while one rule produced the terms and became a bug
 * the moment a second source existed: the settings panel would list the judge's
 * terms while the prose underlined the rules'. One derivation, one answer —
 * the same discipline the core/UI split already follows for cross-references.
 */
export { glossary } from './useDocument'
import { glossary as documentGlossary } from './useDocument'

export const glossaryByTerm = computed(() => glossaryIndex(documentGlossary.value))

export interface PreviewState {
  section: Section
  /** Viewport rect of the element that triggered the preview */
  anchor: DOMRect
  backlinks: CrossRef[]
  /** An explicit §N reference, or an implicit term */
  kind: 'ref' | 'term'
  /** For a term: how many times it occurs across the document */
  usages?: number
}

export const preview = ref<PreviewState | null>(null)

/**
 * Inline expansion.
 *
 * Hover preview covers "a glance is enough"; the return stack covers "I have to
 * go there and read it". This covers the case in between: **I need to keep
 * looking at it while continuing to read what I am on.**
 *
 * This need was first built as a sidebar (pinning) and failed. Not because the
 * concept was wrong, but because the form was: a sidebar shows a 340px-wide
 * copy at a smaller size with entirely different line breaks — that is not
 * comparison, it is the same content in two layouts, with the eye crossing half
 * the screen to re-orient. It amounts to a second, worse copy of the document.
 *
 * Inline expansion splices the target **into the position you are reading**:
 * same width, same type size, same layout, zero eye travel. More importantly it
 * demands no new habit — you were already hovering for the preview; this is one
 * more click.
 */
export interface Expansion {
  id: string
  section: Section
}

export const expansions = ref<Expansion[]>([])

/** Block-level ancestor that can host the expansion. Inserting mid-paragraph
 * would split a sentence in half. */
const BLOCK_TAGS = new Set(['P', 'LI', 'TD', 'TH', 'BLOCKQUOTE', 'PRE', 'DIV', 'TABLE'])

function blockAncestor(el: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = el
  while (node && node !== document.body) {
    if (BLOCK_TAGS.has(node.tagName) && node.classList.contains('node-content')) return node
    if (BLOCK_TAGS.has(node.tagName) && node.parentElement?.classList.contains('node-content')) return node
    node = node.parentElement
  }
  return el.closest('p, li, blockquote, pre, table') as HTMLElement | null
}

let seq = 0

/** Insert a placeholder after the trigger's block; Vue fills it via Teleport */
export function expandHere(section: Section, anchor: HTMLElement): void {
  const block = blockAncestor(anchor)
  if (!block || !block.parentNode) return

  const id = `x${++seq}`
  const slot = document.createElement('div')
  slot.className = 'xref-slot'
  slot.dataset.expand = id
  block.parentNode.insertBefore(slot, block.nextSibling)

  hidePreview()
  expansions.value = [...expansions.value, { id, section }]
}

export function collapseExpansion(id: string): void {
  expansions.value = expansions.value.filter((e) => e.id !== id)
  // Remove the placeholder only after Teleport has unmounted, or the node would
  // be pulled out from under Vue
  requestAnimationFrame(() => {
    document.querySelector(`[data-expand="${id}"]`)?.remove()
  })
}

export function collapseAllExpansions(): void {
  for (const e of [...expansions.value]) collapseExpansion(e.id)
}

/**
 * Return stack.
 *
 * Preview covers "a glance is enough"; this covers the rest — actually needing
 * to go and read that section. A jump without a return path is one-way: your
 * position is gone, and "followed a reference, could not get back" is the main
 * way reading position is lost in these documents.
 *
 * What is recorded is the **exact scroll offset**, not a section id: returning
 * to the top of a section and returning to the line you left are different
 * things, and only the latter counts as getting back.
 */
export interface NavEntry {
  sectionId: string | null
  scrollTop: number
  /** Destination shown on the back button */
  label: string
}

export const navStack = ref<NavEntry[]>([])

function activeScroller(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.focus-scroll, .reader')
}

function currentEntry(): NavEntry {
  const structure = docStructure.value
  // The label should say where you actually were, so prefer the section matching
  // the scroll position. cursorId is the keyboard cursor and does not move at all
  // when scrolling by mouse — using it would name the wrong destination, and
  // naming the destination is the whole point of this button.
  const here = visibleId.value ?? cursorId.value
  const at = structure?.flat.find((s) => s.id === here) ?? null
  return {
    sectionId: here,
    scrollTop: activeScroller()?.scrollTop ?? 0,
    label: at?.title ?? '原处',
  }
}

export function canGoBack(): boolean {
  return navStack.value.length > 0
}

export function goBack(): void {
  const entry = navStack.value.pop()
  if (!entry) return
  hidePreview()
  cursorId.value = entry.sectionId
  requestAnimationFrame(() => {
    activeScroller()?.scrollTo({ top: entry.scrollTop, behavior: 'smooth' })
  })
}

export function sectionForRef(target: string): Section | null {
  return crossrefs.value?.byNumber.get(target) ?? null
}

export function showPreview(target: string, anchor: DOMRect): void {
  const section = sectionForRef(target)
  if (!section) return
  preview.value = {
    section,
    anchor,
    kind: 'ref',
    backlinks: crossrefs.value?.backlinks.get(section.id) ?? [],
  }
}

export function showTermPreview(term: string, anchor: DOMRect): void {
  const entry = glossaryByTerm.value.get(term.toLowerCase())
  if (!entry) return
  preview.value = {
    section: entry.section,
    anchor,
    kind: 'term',
    usages: entry.count,
    backlinks: crossrefs.value?.backlinks.get(entry.section.id) ?? [],
  }
}

/** Term jump: the target is also a Section, and it uses the same return stack */
export function gotoTerm(term: string): void {
  const entry = glossaryByTerm.value.get(term.toLowerCase())
  if (entry) gotoSection(entry.section)
}

/**
 * Closing the preview needs a grace period.
 *
 * On its way from `§5.3` to the card, the pointer necessarily leaves the
 * trigger first — closing at that instant makes the card's buttons impossible
 * to click. So leaving only **schedules** the close, and entering the card
 * cancels it.
 */
let hideTimer: number | undefined

export function hidePreview(): void {
  window.clearTimeout(hideTimer)
  preview.value = null
}

export function scheduleHide(delay = 220): void {
  window.clearTimeout(hideTimer)
  hideTimer = window.setTimeout(() => {
    preview.value = null
  }, delay)
}

export function cancelHide(): void {
  window.clearTimeout(hideTimer)
}

/** Expansions must be cleared when switching documents: they point at sections
 * of the previous one */
watch(docStructure, () => {
  expansions.value = []
  document.querySelectorAll('.xref-slot').forEach((el) => el.remove())
  navStack.value = []
})

/** Jump only when preview is not enough. Expands the target and its ancestors,
 * so the jump does not land on a wall of collapsed sections. */
export function gotoRef(target: string): void {
  const section = sectionForRef(target)
  if (section) gotoSection(section)
}

function gotoSection(section: Section): void {
  const structure = docStructure.value
  if (!structure) return

  // Push the current position before jumping — the other order records the target
  navStack.value.push(currentEntry())
  hidePreview()
  focusMode.value = false
  revealSection(section, structure.flat)
  cursorId.value = section.id
  requestAnimationFrame(() => scrollToSection(section.id))
}

/** For the preview card: the opening sentences of the target section */
export function excerptOf(section: Section, max = 140): string {
  const text = (section.body || section.content)
    .split('\n')
    .filter((l) => l.trim() && !/^\s{0,3}(`{3,}|~{3,}|\||#)/.test(l))
    .join(' ')
    .replace(/[*_`>]/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > max ? `${text.slice(0, max)}…` : text
}
