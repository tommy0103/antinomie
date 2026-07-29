<script setup lang="ts">
import MarkdownRender from 'markstream-vue'
import { formatReadingTime } from '../core/stats'
import { renderProps } from '../render/renderProps'
import { collapseExpansion, expansions } from '../state/useReferences'

/**
 * 就地展开的内容块。
 *
 * 用 Teleport 投进指令插在正文里的占位符——这样内容由 Vue 渲染（要 MarkdownRender），
 * 位置却由正文的 DOM 决定（要插在你正在读的那一段之后）。
 *
 * 关键是**它不缩小**：宽度、字号、字族、行距全部继承外层 `.prose`，和周围正文
 * 完全一致。侧栏版失败就失败在这里——一份被压缩过的副本没法用来对照。
 * 唯一的区别是左侧一道竖线和一行来源标注，说明这段是被引进来的，不是原文。
 */
</script>

<template>
  <Teleport
    v-for="e in expansions"
    :key="e.id"
    :to="`[data-expand='${e.id}']`"
    defer
  >
    <aside class="xexp">
      <header class="xexp-head">
        <span class="xexp-from">展开自</span>
        <span class="xexp-title">{{ e.section.title }}</span>
        <span class="meta">{{ formatReadingTime(e.section.stats.readingMinutes) }}</span>
        <button class="xexp-close" title="收起" @click="collapseExpansion(e.id)">
          <svg viewBox="0 0 16 16" width="12" height="12">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </button>
      </header>

      <div v-autospace v-refs v-code-copy class="xexp-body">
        <MarkdownRender :content="e.section.content" v-bind="renderProps" />
      </div>
    </aside>
  </Teleport>
</template>

<style scoped>
.xexp {
  margin: 0.9em 0 1.2em;
  padding: 0 0 0 1.1em;
  border-left: 2px solid var(--accent-soft);
}

.xexp-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 0.6em;
}

.xexp-from {
  font-family: var(--font-sans);
  font-size: 11px;
  color: var(--ink-faint);
  flex: none;
}

.xexp-title {
  flex: 1;
  min-width: 0;
  font-family: var(--font-serif);
  font-size: 13px;
  font-weight: 600;
  color: var(--accent);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.xexp-close {
  flex: none;
  color: var(--ink-ghost);
}

.xexp-close:hover {
  color: var(--accent);
}

/*
 * 正文一律继承外层 .prose——不改字号、不改行宽。
 * 展开块要和周围文字长得一模一样，否则又变成「另一份排版的副本」。
 */
.xexp-body {
  color: var(--ink-soft);
}
</style>
