import { createApp, h } from 'vue'
import MarkdownRender from 'markstream-vue'
import sampleRaw from './assets/sample-writing-a-language.md?raw'

import 'markstream-vue/index.css'

/**
 * 对照页：把同一份 markdown 交给 markstream 直接渲染，只用它自带的样式。
 *
 * 这个页面存在的意义是当**基线**——README 里那张对比图的左半边就是它。
 * 因此它必须是公平的：不做任何刻意的劣化，用的就是这个库开箱即用的默认值。
 * 这里只加了页面内边距，除此之外一行样式都没有。
 *
 * 它同时也是排版基座的回归参照：改完 styles/ 之后打开 /plain.html 对一眼，
 * 就知道自己那一层到底改动了什么。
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
