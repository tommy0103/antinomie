import type { Directive } from 'vue'
import { prefs } from '../state/usePrefs'

/**
 * 中英文之间自动补空格。
 *
 * 「读 Part B 里 FD / 依赖理论那几章」——不加空格时，汉字与拉丁字母贴在一起，
 * 视觉上黏成一团。几乎所有 markdown 渲染器都不处理这件事。
 *
 * 这里不往文本里插入真的空格字符，而是插入一个空的 <span class="hws">，
 * 用 margin 制造间距。理由：插入真空格会污染复制出来的文本，也会破坏
 * 全文检索的匹配位置——一个只读阅读器不该悄悄改写原文。
 */

const CJK = '\\u2E80-\\u2EFF\\u3000-\\u303F\\u3040-\\u30FF\\u3200-\\u33FF\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF'
const LATIN = 'A-Za-z0-9'
// 这些标点贴着汉字时也需要一点呼吸空间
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

/** 找出一个文本节点里所有需要插入间距的偏移量 */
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
    // 从后往前切，避免前面的切分让后面的偏移量失效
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
 * markstream 会异步补渲染（Shiki 高亮、Mermaid 图、表格测量），所以一次性处理
 * 不够，需要跟着 DOM 变化补。观察器只对新出现的文本节点生效——已处理的节点
 * 记在 WeakSet 里，因此不会自激。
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
