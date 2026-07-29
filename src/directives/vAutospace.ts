import type { Directive } from 'vue'
import { prefs } from '../state/usePrefs'

/**
 * Automatic spacing between CJK and Latin runs.
 *
 * Without it, Han characters and Latin letters sit flush against each other and
 * visually congeal. Almost no markdown renderer handles this.
 *
 * No real space character is inserted into the text; an empty
 * `<span class="hws">` is, and the gap comes from its margin. Reason: real
 * spaces would pollute copied text and shift match offsets in full-text search.
 * A read-only reader should not quietly rewrite the source.
 */

const CJK = '\\u2E80-\\u2EFF\\u3000-\\u303F\\u3040-\\u30FF\\u3200-\\u33FF\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF'
const LATIN = 'A-Za-z0-9'
// These marks also need breathing room when flush against Han characters
const LATIN_EDGE = '@#$%^&*=+\\\\/|~`'

const CJK_THEN_LATIN = new RegExp(`([${CJK}])(?=[${LATIN}${LATIN_EDGE}])`, 'g')
const LATIN_THEN_CJK = new RegExp(`([${LATIN}${LATIN_EDGE}%])(?=[${CJK}])`, 'g')

const SKIP_TAGS = new Set(['PRE', 'CODE', 'KBD', 'SAMP', 'SCRIPT', 'STYLE', 'TEXTAREA', 'SVG'])

const processed = new WeakSet<Text>()

function shouldSkip(node: Node): boolean {
  let el: Node | null = node.parentNode
  while (el && el.nodeType === Node.ELEMENT_NODE) {
    const element = el as Element
    if (SKIP_TAGS.has(element.tagName)) return true
    if (element.hasAttribute('data-no-autospace')) return true
    el = element.parentNode
  }
  return false
}

/** Offsets within a text node where a gap should be inserted */
function boundaries(text: string): number[] {
  const offsets = new Set<number>()
  for (const m of text.matchAll(CJK_THEN_LATIN)) offsets.add(m.index + m[1].length)
  for (const m of text.matchAll(LATIN_THEN_CJK)) offsets.add(m.index + m[1].length)
  return [...offsets].sort((a, b) => a - b)
}

function makeSpacer(doc: Document): HTMLElement {
  const span = doc.createElement('span')
  span.className = 'hws'
  span.setAttribute('aria-hidden', 'true')
  return span
}

function apply(root: HTMLElement): void {
  const doc = root.ownerDocument
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const targets: Text[] = []

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text
    if (processed.has(text)) continue
    processed.add(text)
    if (!text.data.trim() || shouldSkip(text)) continue
    if (boundaries(text.data).length) targets.push(text)
  }

  for (const text of targets) {
    const parent = text.parentNode
    if (!parent) continue
    // Split back-to-front so earlier splits do not invalidate later offsets
    const offsets = boundaries(text.data).reverse()
    for (const offset of offsets) {
      const tail = text.splitText(offset)
      processed.add(tail)
      parent.insertBefore(makeSpacer(doc), tail)
    }
  }
}

const observers = new WeakMap<HTMLElement, MutationObserver>()
const timers = new WeakMap<HTMLElement, number>()

function schedule(el: HTMLElement): void {
  const existing = timers.get(el)
  if (existing) window.clearTimeout(existing)
  timers.set(
    el,
    window.setTimeout(() => {
      timers.delete(el)
      if (prefs.autospace) apply(el)
    }, 32),
  )
}

/**
 * markstream renders asynchronously in places (Shiki highlighting, Mermaid
 * diagrams, table measurement), so a single pass is not enough; the observer
 * keeps up with DOM changes. It only acts on newly appearing text nodes —
 * processed ones are held in a WeakSet, so it never re-triggers itself.
 */
export const vAutospace: Directive<HTMLElement> = {
  mounted(el) {
    if (prefs.autospace) apply(el)
    const observer = new MutationObserver(() => schedule(el))
    observer.observe(el, { childList: true, subtree: true, characterData: true })
    observers.set(el, observer)
  },
  updated(el) {
    if (prefs.autospace) schedule(el)
  },
  unmounted(el) {
    observers.get(el)?.disconnect()
    observers.delete(el)
    const timer = timers.get(el)
    if (timer) window.clearTimeout(timer)
  },
}
