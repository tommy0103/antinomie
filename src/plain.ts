import { createApp, h } from 'vue'
import MarkdownRender from 'markstream-vue'
import sampleRaw from './assets/sample-writing-a-language.md?raw'

import 'markstream-vue/index.css'

/**
 * Control page: the same markdown handed straight to markstream, with only the
 * library's own styles.
 *
 * This page exists to be a **baseline** — it is the left half of the comparison
 * image in the README. So it has to be fair: nothing deliberately degraded, just
 * the library's out-of-the-box defaults. The only addition is page padding.
 *
 * It doubles as a regression reference for the typography layer: after editing
 * styles/, open /plain.html and compare to see what our layer actually changed.
 */

const style = document.createElement('style')
style.textContent = `
  body { margin: 0; }
  .plain-wrap { padding: 26px 28px; }
`
document.head.appendChild(style)

createApp({
  render: () =>
    h('div', { class: 'plain-wrap' }, [h(MarkdownRender, { content: sampleRaw, final: true })]),
}).mount('#app')
