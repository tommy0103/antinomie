<script setup lang="ts">
import MarkdownRender from 'markstream-vue'
import { formatReadingTime } from '../core/stats'
import { renderProps } from '../render/renderProps'
import { collapseExpansion, expansions } from '../state/useReferences'

/**
 * The inline expansion block.
 *
 * Teleported into a placeholder the directive inserted in the prose, so that the
 * content is rendered by Vue (it needs MarkdownRender) while its position is
 * decided by the prose DOM (it has to sit right after the paragraph you are on).
 *
 * The essential property is that **it does not shrink**: width, type size,
 * family and leading are all inherited from the enclosing `.prose`, identical to
 * the surrounding text. That is exactly where the sidebar version failed — a
 * compressed copy cannot be used for comparison. The only distinguishing marks
 * are a left rule and a source line, saying this passage was brought in.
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
        <span class="xexp-from">expanded from</span>
        <span class="xexp-title">{{ e.section.title }}</span>
        <span class="meta">{{ formatReadingTime(e.section.stats.readingMinutes) }}</span>
        <button class="xexp-close" title="Collapse" @click="collapseExpansion(e.id)">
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
 * Body inherits from the enclosing .prose — no type-size or measure changes.
 * The expansion has to look exactly like the surrounding text, or it becomes
 * another copy in another layout.
 */
.xexp-body {
  color: var(--ink-soft);
}
</style>
