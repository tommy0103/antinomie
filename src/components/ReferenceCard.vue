<script setup lang="ts">
import { computed } from 'vue'
import { sectionNumber } from '../core/crossrefs'
import { formatReadingTime } from '../core/stats'
import {
  cancelHide,
  excerptOf,
  expandHere,
  gotoRef,
  gotoTerm,
  hidePreview,
  preview,
} from '../state/useReferences'

/**
 * 引用悬停预览卡片。
 *
 * 存在的全部理由：**看一眼就够的时候，不要发生跳转。**
 * 跳转的代价是丢失阅读位置，而设计文档里跟着 §N 翻回去、然后回不到原处，
 * 是「读着读着得回头重读」最可控的一个成因。
 *
 * 因此卡片里放的是「够不够判断要不要真的跳过去」所需的最小信息：
 * 标题、开头几句、篇幅、以及它总共被引用了多少次（引得多说明是枢纽，值得读透）。
 */

const MARGIN = 10
const WIDTH = 380

function expand() {
  const p = preview.value
  if (!p) return
  // 展开在触发这次预览的那个引用所在的块之后
  const anchor = document.elementFromPoint(
    p.anchor.left + p.anchor.width / 2,
    p.anchor.top + p.anchor.height / 2,
  ) as HTMLElement | null
  const el = anchor?.closest('.xref, .xterm') as HTMLElement | null
  if (el) expandHere(p.section, el)
}

function jump() {
  const p = preview.value
  if (!p) return
  // 术语与 §N 最终都跳到同一种东西（一个 Section），走同一条返回栈
  if (p.kind === 'term') gotoTerm(p.section.title.match(/[A-Za-z][A-Za-z0-9_]{2,}/)?.[0] ?? '')
  else gotoRef(sectionNumber(p.section.title) ?? '')
}

const position = computed(() => {
  const p = preview.value
  if (!p) return null
  const a = p.anchor
  // 默认贴在引用下方；下方放不下就翻到上方
  const below = a.bottom + MARGIN
  const flip = below + 200 > window.innerHeight && a.top > 220
  const left = Math.min(Math.max(MARGIN, a.left - 20), window.innerWidth - WIDTH - MARGIN)
  return {
    left: `${left}px`,
    ...(flip ? { bottom: `${window.innerHeight - a.top + MARGIN}px` } : { top: `${below}px` }),
  }
})
</script>

<template>
  <div
    v-if="preview && position"
    class="xref-card"
    :style="position"
    @mouseenter="cancelHide"
    @mouseleave="hidePreview"
  >
    <header class="xref-card-head">
      <span v-if="preview.kind === 'term'" class="xref-card-kind">定义于</span>
      <span class="xref-card-title">{{ preview.section.title }}</span>
      <span class="meta">{{ formatReadingTime(preview.section.stats.readingMinutes) }}</span>
    </header>

    <p class="xref-card-body">{{ excerptOf(preview.section) }}</p>

    <footer class="xref-card-foot">
      <span v-if="preview.kind === 'term'" class="meta">
        这个术语在全文出现 {{ preview.usages }} 次
      </span>
      <span v-else-if="preview.backlinks.length > 1" class="meta">
        全文共 {{ preview.backlinks.length }} 处引用这一节
      </span>
      <span v-else class="meta">仅此一处引用</span>
      <span class="xref-card-actions">
        <!--
          「在此处展开」排在前面：它是默认动作。跳过去要付出丢失阅读位置的风险
          （虽然有返回栈），就地展开没有这个代价。
        -->
        <button class="xref-card-go" @click="expand">在此处展开</button>
        <button class="xref-card-go xref-card-go--weak" @click="jump">跳过去 →</button>
      </span>
    </footer>
  </div>
</template>

<style scoped>
.xref-card {
  position: fixed;
  z-index: 70;
  width: 380px;
  max-width: calc(100vw - 20px);
  padding: 12px 14px;
  background: var(--paper-raised);
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius);
  box-shadow: var(--shadow-md);
  animation: xref-in 0.12s ease;
}

@keyframes xref-in {
  from { opacity: 0; transform: translateY(-3px); }
  to { opacity: 1; transform: none; }
}

.xref-card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}

.xref-card-kind {
  font-size: 11px;
  color: var(--ink-faint);
  flex: none;
}

.xref-card-title {
  font-family: var(--font-serif);
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
}

.xref-card-body {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 13px;
  line-height: 1.72;
  color: var(--ink-soft);
}

.xref-card-foot {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--rule);
}

.xref-card-actions {
  display: flex;
  gap: 12px;
  flex: none;
}

.xref-card-go {
  font-size: 11.5px;
  color: var(--accent);
  white-space: nowrap;
}

.xref-card-go--weak {
  color: var(--ink-faint);
}

.xref-card-go--weak:hover {
  color: var(--accent);
}

.xref-card-go:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
