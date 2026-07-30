<script setup lang="ts">
import { describeKind } from '../core/shape'
import {
  can,
  capabilities,
  docStructure,
  documentShape,
  judgedKind,
  judgedKindReason,
  verdictSource,
} from '../state/useDocument'
import { judgeError, judgeStatus } from '../state/useJudge'
import { resetDocument } from '../state/useReadState'
import { prefs, type FoldMode, type Measure, type ThemeMode } from '../state/usePrefs'
import { settingsOpen } from '../state/useUi'

const themes: Array<{ value: ThemeMode; label: string }> = [
  { value: 'paper', label: '纸' },
  { value: 'dark', label: '暗' },
  { value: 'auto', label: '跟随系统' },
]

const measures: Array<{ value: Measure; label: string }> = [
  { value: 'compact', label: '窄' },
  { value: 'normal', label: '标准' },
  { value: 'wide', label: '宽' },
]

const folds: Array<{ value: FoldMode; label: string; hint: string }> = [
  { value: 'auto', label: '自动', hint: '按文档形态决定' },
  { value: 'all', label: '全部折叠', hint: '打开即是一份大纲' },
  { value: 'sections', label: '只折小节', hint: '大节展开，内部折叠' },
  { value: 'none', label: '全部展开', hint: '传统阅读器行为' },
]

function reset() {
  const structure = docStructure.value
  if (!structure) return
  if (!window.confirm('清除这份文档的全部阅读状态与勾选？')) return
  resetDocument(structure.sections, structure.flat)
}
</script>

<template>
  <div v-if="settingsOpen" class="settings-layer" @click.self="settingsOpen = false">
    <div class="settings">
      <section class="row">
        <span class="row-label">主题</span>
        <div class="row-controls">
          <button v-for="t in themes" :key="t.value" class="chip chip--mini"
            :data-active="prefs.theme === t.value" @click="prefs.theme = t.value">{{ t.label }}</button>
        </div>
      </section>

      <section class="row">
        <span class="row-label">行宽</span>
        <div class="row-controls">
          <button v-for="m in measures" :key="m.value" class="chip chip--mini"
            :data-active="prefs.measure === m.value" @click="prefs.measure = m.value">{{ m.label }}</button>
        </div>
      </section>

      <section class="row">
        <span class="row-label">字号</span>
        <div class="row-controls">
          <button class="chip chip--mini" @click="prefs.fontScale = Math.max(0.85, +(prefs.fontScale - 0.05).toFixed(2))">A−</button>
          <span class="scale meta">{{ Math.round(prefs.fontScale * 100) }}%</span>
          <button class="chip chip--mini" @click="prefs.fontScale = Math.min(1.4, +(prefs.fontScale + 0.05).toFixed(2))">A+</button>
        </div>
      </section>

      <hr />

      <section class="row row--stack">
        <span class="row-label">打开文档时</span>
        <div class="fold-options">
          <button v-for="f in folds" :key="f.value" class="fold-option"
            :data-active="prefs.foldMode === f.value" @click="prefs.foldMode = f.value">
            <span class="fold-label">{{ f.label }}</span>
            <span class="fold-hint">{{ f.hint }}</span>
          </button>
        </div>
        <!--
          The automatic verdict has to be shown. A default that changes for no
          visible reason is among the most confusing things software does; naming
          what it decided and why also tells the user how to override it.
        -->
        <p v-if="prefs.foldMode === 'auto' && verdictSource === 'judge' && judgedKind" class="note meta">
          本文档判为<strong>{{ judgedKind }}</strong>。{{ judgedKindReason }}
        </p>
        <p v-else-if="prefs.foldMode === 'auto' && documentShape" class="note meta">
          本文档判为<strong>{{ describeKind(documentShape.kind) }}</strong>，
          因此{{ documentShape.foldMode === 'all' ? '全部折叠' : '全部展开' }}。
          依据：{{ documentShape.reasons.join('；') }}
        </p>
        <p class="note meta">改动在下次打开文档时生效</p>
      </section>

      <hr />

      <!--
        The capability set has to be laid out. A feature vanishing unexplained is
        more confusing than a feature that is useless — saying what is on, what is
        off and why keeps it from looking like a bug.
      -->
      <section class="row row--stack">
        <div class="caps-head">
          <span class="row-label">本文档启用的能力</span>
          <!--
            Which judge decided is not a detail. The rules and the model
            disagree on real documents — on the reference sample they differ on
            item checking — so a reader comparing the two needs to know which
            one is talking, or the panel reads as self-contradictory.
          -->
          <span class="source" :data-source="verdictSource">
            {{ verdictSource === 'judge' ? '判官判定' : '规则判定' }}
          </span>
        </div>
        <p v-if="judgeStatus === 'failed'" class="note meta">
          判官调用失败（{{ judgeError }}），下面是规则判定的结果。
        </p>
        <ul class="caps">
          <li v-for="c in capabilities" :key="c.id" :data-on="c.on">
            <span class="cap-name">{{ c.label }}</span>
            <span class="cap-reason">{{ c.reason }}</span>
          </li>
        </ul>
      </section>

      <hr />

      <label class="toggle">
        <input v-model="prefs.autospace" type="checkbox" />
        <span>中英文之间自动加空格</span>
      </label>
      <label class="toggle">
        <input v-model="prefs.codeWrap" type="checkbox" />
        <span>代码块折行</span>
      </label>
      <label class="toggle" title="CommonMark 规定段落内的单个换行应合并为空格；勾选则按原文断行">
        <input v-model="prefs.preserveLineBreaks" type="checkbox" />
        <span>保留段落内的换行</span>
      </label>
      <!-- Without manual marks this switch has nothing to act on -->
      <label v-if="can('sectionMarks')" class="toggle">
        <input v-model="prefs.autoCollapseRead" type="checkbox" />
        <span>标记已读后自动折叠</span>
      </label>

      <hr />

      <button class="danger" @click="reset">清除本文档的阅读状态</button>
    </div>
  </div>
</template>

<style scoped>
.settings-layer {
  position: fixed;
  inset: 0;
  z-index: 55;
}

/* Thin, so a scrolling panel does not announce itself as a second scroll area */
.settings::-webkit-scrollbar {
  width: 8px;
}

.settings::-webkit-scrollbar-thumb {
  background: var(--rule-strong);
  border: 2px solid var(--paper-raised);
  border-radius: 999px;
}

.settings::-webkit-scrollbar-track {
  background: transparent;
}

.settings {
  position: absolute;
  /*
   * Anchored below both bars. The demo strip was added above the top bar and
   * this still measured from the top bar alone, so the panel sat too high.
   */
  top: calc(var(--demobar-height) + var(--topbar-height) + 6px);
  /*
   * The panel outgrew the viewport once the judge started writing a full
   * sentence of reasoning per capability — seven of those is taller than a
   * laptop screen, and the overflow was simply clipped, so the last capability
   * and the reset button were unreachable.
   */
  max-height: calc(100vh - var(--demobar-height) - var(--topbar-height) - 18px);
  overflow-y: auto;
  overscroll-behavior: contain;
  right: 12px;
  width: 288px;
  padding: 14px;
  background: var(--paper-raised);
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.row--stack {
  display: block;
}

.row-label {
  font-size: 12px;
  color: var(--ink-soft);
}

.row-controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.chip--mini {
  height: 22px;
  font-size: 11px;
  padding: 0 8px;
}

.scale {
  min-width: 34px;
  text-align: center;
}

hr {
  border: none;
  border-top: 1px solid var(--rule);
  margin: 12px 0;
}

.fold-options {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 8px;
}

.fold-option {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 7px 9px;
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  text-align: left;
}

.fold-option[data-active='true'] {
  border-color: var(--accent-soft);
  background: var(--accent-wash);
}

.fold-label {
  font-size: 12.5px;
  color: var(--ink);
}

.fold-hint {
  font-size: 11px;
  color: var(--ink-faint);
}

.note {
  margin: 7px 0 0;
}

.caps-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.source {
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid var(--rule);
  color: var(--ink-faint);
}

.source[data-source='judge'] {
  border-color: var(--accent-soft);
  background: var(--accent-wash);
  color: var(--accent);
}

.caps {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
}

.caps li {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 5px 0 5px 15px;
  position: relative;
}

.caps li::before {
  content: '';
  position: absolute;
  left: 2px;
  top: 10px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  border: 1px solid var(--rule-strong);
}

.caps li[data-on='true']::before {
  background: var(--read);
  border-color: var(--read);
}

.cap-name {
  font-size: 12px;
  color: var(--ink);
}

.caps li[data-on='false'] .cap-name {
  color: var(--ink-faint);
}

.cap-reason {
  font-size: 11px;
  line-height: 1.5;
  color: var(--ink-faint);
}

.toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 0;
  font-size: 12.5px;
  color: var(--ink-soft);
  cursor: pointer;
}

.toggle input {
  accent-color: var(--accent);
}

.danger {
  width: 100%;
  padding: 7px;
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  font-size: 12px;
  color: var(--ink-faint);
}

.danger:hover {
  border-color: #b4553f;
  color: #b4553f;
}
</style>
