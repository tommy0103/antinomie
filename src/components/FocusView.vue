<script setup lang="ts">
import { computed } from 'vue'
import MarkdownRender from 'markstream-vue'
import { formatReadingTime, formatVolume } from '../core/stats'
import { docStructure } from '../state/useDocument'
import { renderProps } from '../render/renderProps'
import { furthestProgress, progressOf, setStatus, statusOf } from '../state/useReadState'
import { can } from '../state/useDocument'
import { cursorId, focusMode, topSectionOf } from '../state/useUi'

/**
 * 专注模式：一次只渲染一节。
 *
 * 设计上的三个刻意选择：
 *
 * 1. **只渲染当前节**，不是把别的变灰。灰掉的文字仍然占据视野、仍然在余光里
 *    抢注意力；不渲染才是真的不存在。
 * 2. **渲染整棵子树的原文**（section.content），不复用主视图那套逐节折叠的组件。
 *    专注模式要的是一段连续的、有头有尾的阅读，不是又一层抽屉。
 * 3. **底部是一个动作而不是一条滚动条**。读完按一下，标记已读并进入下一节——
 *    把「无限滚动」换成「有限循环」，每一轮都有明确的开始、结束和结果。
 */

const sections = computed(() => docStructure.value?.sections ?? [])
const current = computed(() => topSectionOf(sections.value, cursorId.value))
const index = computed(() =>
  current.value ? sections.value.findIndex((s) => s.id === current.value!.id) : -1,
)
const progress = computed(() =>
  can('sectionMarks') ? progressOf(sections.value) : furthestProgress(sections.value),
)
const status = computed(() => (current.value ? statusOf(current.value.id) : 'unread'))

function go(delta: number) {
  const next = sections.value[index.value + delta]
  if (next) {
    cursorId.value = next.id
    document.querySelector('.focus-scroll')?.scrollTo({ top: 0 })
  }
}

/** 读完 / 跳过之后自动前进——这是「循环」成立的关键一步 */
function settle(next: 'read' | 'skipped') {
  if (!current.value) return
  setStatus(current.value.id, next)
  if (index.value + 1 < sections.value.length) go(1)
  else focusMode.value = false
}


defineExpose({ go, settle })
</script>

<template>
  <div v-if="current" class="focus">
    <header class="focus-bar">
      <button class="focus-exit" title="回到大纲 (Esc)" @click="focusMode = false">
        ← 大纲
      </button>

      <div class="focus-pos meta">
        第 {{ index + 1 }} / {{ sections.length }} 节
        <span class="dot">·</span>
        {{ formatReadingTime(current.stats.readingMinutes) }}
        <span class="dot">·</span>
        {{ formatVolume(current.stats) }}
      </div>


      <div class="focus-track" :title="`已处理 ${progress.settled}/${progress.total}`">
        <span class="focus-fill" :style="{ width: `${progress.ratio * 100}%` }" />
      </div>
    </header>

    <div class="focus-scroll">
      <article class="focus-inner">
        <h1 class="focus-title">
          {{ current.title }}
          <span v-if="current.marks.stars" class="focus-stars">
            {{ '★'.repeat(current.marks.stars) }}
          </span>
        </h1>
        <p v-if="current.marks.note" class="focus-note">{{ current.marks.note }}</p>

        <div v-autospace v-refs v-code-copy class="prose">
          <MarkdownRender :content="current.content" v-bind="renderProps" />
        </div>

        <!--
          正文结束处就是终点。有终点，注意力才有目标梯度——
          这是「一次只读一节」相对无限滚动的全部意义。
        -->
        <!--
          终点处的动作也是分场景的。「读完了 / 跳过」是待办隐喻，只在节本身是
          待办时成立；论证型文档里那两个按钮讲不通，终点处该做的只是往下走。
        -->
        <footer class="focus-end">
          <div v-if="can('sectionMarks')" class="focus-actions">
            <button class="act act--primary" @click="settle('read')">
              读完了
              <span class="act-key">x</span>
            </button>
            <button class="act" @click="settle('skipped')">
              跳过
              <span class="act-key">s</span>
            </button>
          </div>
          <div v-else class="focus-actions">
            <button class="act act--primary" :disabled="index >= sections.length - 1" @click="go(1)">
              下一节
              <span class="act-key">j</span>
            </button>
          </div>
          <p v-if="can('sectionMarks') && status !== 'unread'" class="meta focus-status">
            这一节已标记为{{ status === 'read' ? '已读' : '跳过' }}
          </p>
        </footer>
      </article>
    </div>

    <nav class="focus-nav">
      <button :disabled="index <= 0" @click="go(-1)">
        <span class="kbd">k</span> 上一节
      </button>
      <span class="focus-nav-title">{{ sections[index + 1]?.title ?? '已是最后一节' }}</span>
      <button :disabled="index >= sections.length - 1" @click="go(1)">
        下一节 <span class="kbd">j</span>
      </button>
    </nav>
  </div>
</template>

<style scoped>
.focus {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  height: 100%;
  background: var(--paper);
}

/* ---------- 顶部：位置与进度，只保留这两样 ---------- */

.focus-bar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 22px;
  border-bottom: 1px solid var(--rule);
}

.focus-exit {
  font-size: 12px;
  color: var(--ink-faint);
  padding: 3px 7px;
  border-radius: var(--radius-sm);
}

.focus-exit:hover {
  background: var(--paper-sunken);
  color: var(--ink);
}

.focus-pos {
  flex: 1;
  text-align: center;
}

.dot {
  opacity: 0.4;
  margin: 0 3px;
}

.focus-track {
  width: 90px;
  height: 3px;
  border-radius: 2px;
  background: var(--rule);
  overflow: hidden;
  flex: none;
}

.focus-fill {
  display: block;
  height: 100%;
  background: var(--read);
  transition: width 0.24s ease;
}

/* ---------- 正文 ---------- */

.focus-scroll {
  overflow-y: auto;
  overscroll-behavior-y: contain;
  padding: 7vh 22px 12vh;
}

.focus-inner {
  max-width: calc(var(--measure) + 4em);
  margin: 0 auto;
}

.focus-title {
  font-family: var(--font-serif);
  font-size: 26px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--ink);
  margin: 0 0 6px;
  text-wrap: pretty;
}

.focus-stars {
  font-size: 14px;
  color: var(--star);
  margin-left: 7px;
}

.focus-note {
  margin: 0 0 24px;
  font-family: var(--font-sans);
  font-size: 12px;
  color: var(--accent);
}

.focus-title + .prose {
  margin-top: 24px;
}

/* ---------- 终点 ---------- */

.focus-end {
  margin-top: 40px;
  padding-top: 22px;
  border-top: 1px solid var(--rule);
}

.focus-actions {
  display: flex;
  gap: 9px;
}

.act {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 15px;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius);
  font-size: 13px;
  color: var(--ink-soft);
  transition: all 0.12s ease;
}

.act:hover {
  border-color: var(--accent-soft);
  color: var(--accent);
}

.act--primary {
  background: var(--read);
  border-color: var(--read);
  color: var(--paper-raised);
}

.act--primary:hover {
  color: var(--paper-raised);
  filter: brightness(1.08);
}

.act:disabled {
  opacity: 0.4;
  cursor: default;
}

.act:disabled:hover {
  border-color: var(--rule-strong);
  color: var(--ink-soft);
}

.act-key {
  font-family: var(--font-mono);
  font-size: 10.5px;
  opacity: 0.65;
}

.focus-status {
  margin: 9px 0 0;
}

/* ---------- 底部导航 ---------- */

.focus-nav {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 9px 22px;
  border-top: 1px solid var(--rule);
  background: color-mix(in srgb, var(--paper-sunken) 40%, var(--paper));
}

.focus-nav button {
  font-size: 12px;
  color: var(--ink-faint);
  white-space: nowrap;
}

.focus-nav button:hover:not(:disabled) {
  color: var(--ink);
}

.focus-nav button:disabled {
  opacity: 0.3;
  cursor: default;
}

.focus-nav-title {
  flex: 1;
  text-align: center;
  font-family: var(--font-serif);
  font-size: 12.5px;
  color: var(--ink-ghost);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
