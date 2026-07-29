import type { Directive } from 'vue'

/**
 * 代码块的复制按钮。
 *
 * 这是在补一个我自己造成的退步：为了绕开行号错位，`codeRenderer` 被切成了
 * `'pre'`，顺带把 markstream 自带的代码块头（含复制按钮）也丢掉了。
 *
 * 但「把 YAML 复制出来用」是设计文档读者**本来就在做的动作**——样例设计文档
 * 40% 是代码，它定义的就是给人抄的 schema。任何 markdown 阅读器都有这个按钮，
 * 少了它不是缺个功能，是比基线还差。
 *
 * 不为此装回 Shiki：那套运行时很重，而复制这件事跟语法高亮没有关系。
 */

const COPIED_MS = 1400

function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text)
  // 非安全上下文（比如局域网 http）下 clipboard API 不存在，退回老办法
  return new Promise((resolve, reject) => {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.cssText = 'position:fixed;top:-9999px;opacity:0'
    document.body.appendChild(ta)
    ta.select()
    try {
      document.execCommand('copy')
      resolve()
    } catch (e) {
      reject(e)
    } finally {
      ta.remove()
    }
  })
}

function decorate(root: HTMLElement): void {
  const pres = root.querySelectorAll<HTMLElement>('pre:not([data-copy])')
  for (const pre of pres) {
    pre.dataset.copy = 'on'

    // 包一层定位容器：按钮不能放在 pre 内部，否则会跟着横向滚动跑掉
    const wrap = document.createElement('div')
    wrap.className = 'code-wrap'
    pre.parentNode?.insertBefore(wrap, pre)
    wrap.appendChild(pre)

    const btn = document.createElement('button')
    btn.className = 'code-copy'
    btn.type = 'button'
    btn.textContent = '复制'
    btn.title = '复制这段代码'
    btn.addEventListener('click', async (event) => {
      event.preventDefault()
      event.stopPropagation()
      try {
        await copyText(pre.innerText)
        btn.textContent = '已复制'
        btn.dataset.done = 'true'
      } catch {
        btn.textContent = '复制失败'
      }
      window.setTimeout(() => {
        btn.textContent = '复制'
        delete btn.dataset.done
      }, COPIED_MS)
    })
    wrap.appendChild(btn)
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
      decorate(el)
    }, 40),
  )
}

export const vCodeCopy: Directive<HTMLElement> = {
  mounted(el) {
    decorate(el)
    // markstream 会异步补渲染，代码块不一定在挂载时就已经在 DOM 里
    const observer = new MutationObserver(() => schedule(el))
    observer.observe(el, { childList: true, subtree: true })
    observers.set(el, observer)
  },
  updated(el) {
    schedule(el)
  },
  unmounted(el) {
    observers.get(el)?.disconnect()
    observers.delete(el)
    const timer = timers.get(el)
    if (timer) window.clearTimeout(timer)
  },
}
