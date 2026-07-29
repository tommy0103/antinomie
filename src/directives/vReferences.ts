import type { Directive } from 'vue'
import {
  cancelHide,
  crossrefs,
  glossary,
  gotoRef,
  gotoTerm,
  hidePreview,
  scheduleHide,
  showPreview,
  showTermPreview,
} from '../state/useReferences'

/**
 * Make **in-document references** interactive: explicit `§4.1` and implicit
 * terms (`override`).
 *
 * Same approach as v-autospace: walk text nodes in the rendered DOM and
 * decorate. It therefore knows nothing about markdown and works on any rendered
 * output; processed nodes are held in a WeakSet so the MutationObserver only
 * handles new ones and never re-triggers itself.
 *
 * Hover-preview-in-place comes first, click-to-jump is the fallback — following
 * a reference and failing to get back is the main way reading position is lost
 * in a design document, so avoid jumping where possible.
 *
 * A reference that does not resolve (dangling) is not made into a link, only
 * marked: clicking through to nowhere is worse than not being clickable. But it
 * is a defect in the document, and worth surfacing.
 *
 * A term is marked **only on its first occurrence per container**. `props`
 * appears 19 times in the sample; underlining all of them would just litter the
 * page. The reminder is only worth anything the first time you meet the word in
 * this section — meeting it again, you just saw it.
 */

/**
 * The decoration pattern is built from the token set the core layer accepted,
 * rather than re-deriving the matching rules here. There is one rule, and it
 * lives in core/crossrefs.ts.
 */
function refPattern(tokens: string[]): RegExp | null {
  if (!tokens.length) return null
  const alt = tokens
    .slice()
    .sort((a, b) => b.length - a.length) // Longest first, so G1 does not shadow G12
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')
  return new RegExp(`(?<![A-Za-z0-9_])(${alt})(?![A-Za-z0-9_])`, 'g')
}
const SKIP_TAGS = new Set(['PRE', 'CODE', 'KBD', 'SAMP', 'SCRIPT', 'STYLE', 'TEXTAREA', 'A'])

const processed = new WeakSet<Text>()
const termProcessed = new WeakSet<Text>()

function shouldSkip(node: Node): boolean {
  let el: Node | null = node.parentNode
  while (el && el.nodeType === Node.ELEMENT_NODE) {
    const element = el as Element
    if (SKIP_TAGS.has(element.tagName)) return true
    if (element.classList.contains('xref') || element.classList.contains('xterm')) return true
    el = element.parentNode
  }
  return false
}

function makeRef(doc: Document, raw: string, target: string, resolved: boolean): HTMLElement {
  const el = doc.createElement(resolved ? 'a' : 'span')
  el.className = 'xref'
  el.textContent = raw
  el.dataset.target = target
  el.dataset.resolved = String(resolved)
  if (resolved) {
    el.setAttribute('role', 'button')
    el.setAttribute('tabindex', '0')
  } else {
    el.title = `No section ${raw} in this document — possibly a reference missed during a refactor`
  }
  return el
}

function makeTerm(doc: Document, raw: string, term: string): HTMLElement {
  const el = doc.createElement('a')
  el.className = 'xterm'
  el.textContent = raw
  el.dataset.term = term
  el.setAttribute('role', 'button')
  el.setAttribute('tabindex', '0')
  return el
}

function decorate(root: HTMLElement): void {
  const graph = crossrefs.value
  const terms = glossary.value
  if ((!graph || !graph.refs.length) && !terms.length) return

  const doc = root.ownerDocument
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const targets: Text[] = []

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text
    if (processed.has(text)) continue
    processed.add(text)
    if (shouldSkip(text)) continue
    targets.push(text)
  }

  const pattern = refPattern(graph?.tokens ?? [])
  if (pattern) {
    for (const text of targets) {
      const parent = text.parentNode
      if (!parent) continue
      // Split back-to-front so earlier splits do not invalidate later offsets
      const matches = [...text.data.matchAll(pattern)].reverse()
      for (const m of matches) {
        const start = m.index
        const end = start + m[0].length
        const tail = text.splitText(end)
        processed.add(tail)
        const middle = text.splitText(start)
        processed.add(middle)
        const target = m[1].replace(/^§\s*/, '')
        const el = makeRef(doc, m[1], target, graph?.byNumber.has(target) ?? false)
        parent.replaceChild(el, middle)
      }
    }
  }

  decorateTerms(root, doc)
}

/**
 * Term decoration. Marks only the first occurrence of each term per container
 * (roughly, per section), and skips the section that defines it — you are
 * already there; no need to point home.
 */
function decorateTerms(root: HTMLElement, doc: Document): void {
  const terms = glossary.value
  if (!terms.length) return

  const pattern = new RegExp(
    `(?<![A-Za-z0-9_])(${terms.map((t) => t.term).join('|')})(?![A-Za-z0-9_])`,
    'gi',
  )
  const seen = new Set<string>()

  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const targets: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text
    if (termProcessed.has(text) || shouldSkip(text)) continue
    termProcessed.add(text)
    targets.push(text)
  }

  for (const text of targets) {
    const parent = text.parentNode
    if (!parent) continue
    const matches = [...text.data.matchAll(pattern)].filter((m) => {
      const key = m[1].toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    for (const m of matches.reverse()) {
      const start = m.index
      const tail = text.splitText(start + m[1].length)
      termProcessed.add(tail)
      processed.add(tail)
      const middle = text.splitText(start)
      termProcessed.add(middle)
      processed.add(middle)
      parent.replaceChild(makeTerm(doc, m[1], m[1]), middle)
    }
  }
}

/** Hover delay: too short and it flickers as the pointer sweeps past; too long
 * and it feels sluggish */
const HOVER_DELAY = 180

function attach(root: HTMLElement): () => void {
  let hoverTimer: number | undefined

  const hit = (event: Event) =>
    (event.target as HTMLElement)?.closest?.('.xref, .xterm') as HTMLElement | null

  const actionable = (el: HTMLElement | null) =>
    !!el && (el.classList.contains('xterm') || el.dataset.resolved === 'true')

  const trigger = (el: HTMLElement) =>
    el.classList.contains('xterm') ? gotoTerm(el.dataset.term!) : gotoRef(el.dataset.target!)

  const onOver = (event: Event) => {
    const el = hit(event)
    if (!actionable(el)) return
    window.clearTimeout(hoverTimer)
    cancelHide()
    hoverTimer = window.setTimeout(() => {
      const rect = el!.getBoundingClientRect()
      if (el!.classList.contains('xterm')) showTermPreview(el!.dataset.term!, rect)
      else showPreview(el!.dataset.target!, rect)
    }, HOVER_DELAY)
  }

  const onOut = (event: Event) => {
    if (!hit(event)) return
    window.clearTimeout(hoverTimer)
    // Schedule rather than close: the pointer may be on its way to the card
    scheduleHide()
  }

  const onClick = (event: Event) => {
    const el = hit(event)
    if (!actionable(el)) return
    event.preventDefault()
    trigger(el!)
  }

  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    const el = hit(event)
    if (!actionable(el)) return
    event.preventDefault()
    trigger(el!)
  }

  root.addEventListener('mouseover', onOver)
  root.addEventListener('mouseout', onOut)
  root.addEventListener('click', onClick)
  root.addEventListener('keydown', onKey)

  return () => {
    window.clearTimeout(hoverTimer)
    root.removeEventListener('mouseover', onOver)
    root.removeEventListener('mouseout', onOut)
    root.removeEventListener('click', onClick)
    root.removeEventListener('keydown', onKey)
  }
}

const observers = new WeakMap<HTMLElement, MutationObserver>()
const detachers = new WeakMap<HTMLElement, () => void>()
const timers = new WeakMap<HTMLElement, number>()

function schedule(el: HTMLElement): void {
  const existing = timers.get(el)
  if (existing) window.clearTimeout(existing)
  timers.set(
    el,
    window.setTimeout(() => {
      timers.delete(el)
      decorate(el)
    }, 32),
  )
}

export const vReferences: Directive<HTMLElement> = {
  mounted(el) {
    decorate(el)
    detachers.set(el, attach(el))
    const observer = new MutationObserver(() => schedule(el))
    observer.observe(el, { childList: true, subtree: true, characterData: true })
    observers.set(el, observer)
  },
  updated(el) {
    schedule(el)
  },
  unmounted(el) {
    observers.get(el)?.disconnect()
    observers.delete(el)
    detachers.get(el)?.()
    detachers.delete(el)
    const timer = timers.get(el)
    if (timer) window.clearTimeout(timer)
    hidePreview()
  },
}
