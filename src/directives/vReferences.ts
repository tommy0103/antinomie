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
 * 把正文里的**文档内引用**变成可交互的：显式的 `§4.1`，以及隐式的术语（`override`）。
 *
 * 和 v-autospace 同一个套路：在渲染后的 DOM 上遍历文本节点做装饰，因此不认识
 * markdown，对任何渲染结果都成立；已处理的节点记在 WeakSet 里，MutationObserver
 * 只处理新出现的，不会自激。
 *
 * 悬停就地预览是第一优先，点击跳转是退路——设计文档里「跟着引用翻回去然后回不来」
 * 是丢失阅读位置的主要途径，能不跳就不跳。
 *
 * 解析不到目标的引用（悬空引用）不做成链接，只标一个记号：点过去无处可去反而
 * 更糟，但它是文档本身的缺陷，值得让人看见。
 *
 * 术语**每个容器只标第一次**。props 在全文出现 19 次，全都划线只会把正文划花；
 * 而提醒的价值只在你这一节里第一次遇到它的时候——同一节里再遇到，你刚看过。
 */

/**
 * 装饰用的模式由核心层认定的 token 集现算，而不是在这里再写一遍匹配规则。
 * 规则只有一份，在 core/crossrefs.ts。
 */
function refPattern(tokens: string[]): RegExp | null {
  if (!tokens.length) return null
  const alt = tokens
    .slice()
    .sort((a, b) => b.length - a.length) // 长的优先，避免 G1 抢在 G12 前面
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
    el.title = `文档里没有 ${raw} 这一节——可能是重构时漏改的引用`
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
      // 从后往前切，前面的切分才不会让后面的偏移量失效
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
 * 术语装饰。每个容器（≈ 一节）只标每个术语的第一次出现，
 * 并且跳过定义它的那一节——你已经在那儿了，不需要指路回自己。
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

/** 悬停延时：太快会在鼠标划过时乱闪，太慢又显得迟钝 */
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
    // 排期而非立即关闭：鼠标正在往卡片上移动的路上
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
