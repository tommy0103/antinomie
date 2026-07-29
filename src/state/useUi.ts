import { ref } from 'vue'
import type { Section } from '../core/types'
import { isCollapsed } from './useReadState'

/**
 * Transient UI state: keyboard cursor, overlay toggles, active facet.
 * None of it is persisted — it describes what is on screen right now, not how
 * far through the document you are.
 */

/** Section under the keyboard cursor */
export const cursorId = ref<string | null>(null)
/** Section matching the scroll position, for outline follow-highlighting */
export const visibleId = ref<string | null>(null)

/**
 * Focus mode: render one section at a time.
 *
 * Not the "dim everything else" kind. Text that is merely dimmed still occupies
 * the field of view and still competes for attention, and the scrollbar still
 * has no visible end.
 *
 * Rendering one section at a time turns an endless document into a series of
 * small tasks with definite boundaries: each has a visible beginning and end,
 * an action on completion, and a result (move to the next). Scrolling becomes
 * a loop.
 */
export const focusMode = ref(false)

export const searchOpen = ref(false)
export const searchQuery = ref('')
export const helpOpen = ref(false)
export const settingsOpen = ref(false)

/** Active facet key; null means the normal view */
export const activeFacet = ref<string | null>(null)

/** Term to highlight, applied after the prose has rendered */
export const highlightTerm = ref('')

/**
 * Sections reachable by keyboard: top-level sections plus the children of
 * expanded ones. The inside of a collapsed section is unreachable, matching
 * exactly what is on screen.
 */
export function navigableSections(sections: Section[]): Section[] {
  const out: Section[] = []
  const walk = (list: Section[]) => {
    for (const s of list) {
      out.push(s)
      if (!isCollapsed(s.id) && s.children.length) walk(s.children)
    }
  }
  walk(sections)
  return out
}

export function scrollToSection(id: string, behavior: ScrollBehavior = 'smooth'): void {
  const el = document.getElementById(`section-${id}`)
  if (el) el.scrollIntoView({ block: 'start', behavior })
}

export function closeOverlays(): void {
  searchOpen.value = false
  helpOpen.value = false
  settingsOpen.value = false
}

/** The top-level section containing the given one. Focus mode works in these units. */
export function topSectionOf(sections: Section[], id: string | null): Section | null {
  if (!id) return sections[0] ?? null
  for (const s of sections) {
    if (s.id === id) return s
    const found = (function walk(list: Section[]): boolean {
      return list.some((c) => c.id === id || walk(c.children))
    })(s.children)
    if (found) return s
  }
  return sections[0] ?? null
}
