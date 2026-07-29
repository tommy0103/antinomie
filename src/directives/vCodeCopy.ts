import type { Directive } from 'vue'

/**
 * Copy button for code blocks.
 *
 * This restores a regression: to work around the line-number misalignment,
 * `codeRenderer` was switched to `'pre'`, which took markstream's code block
 * header — and its copy button — with it.
 *
 * But copying a YAML block out is something a design-doc reader **already
 * does**: the sample design doc is 40% code, and that code is the schema meant
 * to be copied. Every markdown viewer has this button; missing it is not a gap
 * in features, it is worse than baseline.
 *
 * Shiki is not reinstalled for this: that runtime is heavy, and copying has
 * nothing to do with syntax highlighting.
 */

const COPIED_MS = 1400

function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text)
  // The clipboard API is absent in non-secure contexts (e.g. plain http over a
  // LAN); fall back to the old approach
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

    // Wrap in a positioned container: a button inside the `pre` would scroll away
    // with the content
    const wrap = document.createElement('div')
    wrap.className = 'code-wrap'
    pre.parentNode?.insertBefore(wrap, pre)
    wrap.appendChild(pre)

    const btn = document.createElement('button')
    btn.className = 'code-copy'
    btn.type = 'button'
    btn.textContent = 'Copy'
    btn.title = 'Copy this code'
    btn.addEventListener('click', async (event) => {
      event.preventDefault()
      event.stopPropagation()
      try {
        await copyText(pre.innerText)
        btn.textContent = 'Copied'
        btn.dataset.done = 'true'
      } catch {
        btn.textContent = 'Failed'
      }
      window.setTimeout(() => {
        btn.textContent = 'Copy'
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
    // markstream renders asynchronously; a code block may not be in the DOM yet
    // at mount time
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
