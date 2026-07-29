<script setup lang="ts">
import { describeKind } from '../core/shape'
import { can, capabilities, docStructure, documentShape } from '../state/useDocument'
import { resetDocument } from '../state/useReadState'
import { prefs, type FoldMode, type Measure, type ThemeMode } from '../state/usePrefs'
import { settingsOpen } from '../state/useUi'

const themes: Array<{ value: ThemeMode; label: string }> = [
  { value: 'paper', label: 'Paper' },
  { value: 'dark', label: 'Dark' },
  { value: 'auto', label: 'System' },
]

const measures: Array<{ value: Measure; label: string }> = [
  { value: 'compact', label: 'Narrow' },
  { value: 'normal', label: 'Normal' },
  { value: 'wide', label: 'Wide' },
]

const folds: Array<{ value: FoldMode; label: string; hint: string }> = [
  { value: 'auto', label: 'Automatic', hint: 'Decided by document shape' },
  { value: 'all', label: 'Collapse all', hint: 'Opens as an outline' },
  { value: 'sections', label: 'Sub-sections only', hint: 'Top level open, inside folded' },
  { value: 'none', label: 'Expand all', hint: 'Conventional reader behaviour' },
]

function reset() {
  const structure = docStructure.value
  if (!structure) return
  if (!window.confirm('Clear all reading state and checkmarks for this document?')) return
  resetDocument(structure.sections, structure.flat)
}
</script>

<template>
  <div v-if="settingsOpen" class="settings-layer" @click.self="settingsOpen = false">
    <div class="settings">
      <section class="row">
        <span class="row-label">Theme</span>
        <div class="row-controls">
          <button v-for="t in themes" :key="t.value" class="chip chip--mini"
            :data-active="prefs.theme === t.value" @click="prefs.theme = t.value">{{ t.label }}</button>
        </div>
      </section>

      <section class="row">
        <span class="row-label">Measure</span>
        <div class="row-controls">
          <button v-for="m in measures" :key="m.value" class="chip chip--mini"
            :data-active="prefs.measure === m.value" @click="prefs.measure = m.value">{{ m.label }}</button>
        </div>
      </section>

      <section class="row">
        <span class="row-label">Text size</span>
        <div class="row-controls">
          <button class="chip chip--mini" @click="prefs.fontScale = Math.max(0.85, +(prefs.fontScale - 0.05).toFixed(2))">A−</button>
          <span class="scale meta">{{ Math.round(prefs.fontScale * 100) }}%</span>
          <button class="chip chip--mini" @click="prefs.fontScale = Math.min(1.4, +(prefs.fontScale + 0.05).toFixed(2))">A+</button>
        </div>
      </section>

      <hr />

      <section class="row row--stack">
        <span class="row-label">On opening a document</span>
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
        <p v-if="prefs.foldMode === 'auto' && documentShape" class="note meta">
          Detected as <strong>{{ describeKind(documentShape.kind) }}</strong>, hence
          {{ documentShape.foldMode === 'all' ? 'collapsed' : 'expanded' }}.
          Because: {{ documentShape.reasons.join('; ') }}
        </p>
        <p class="note meta">Takes effect the next time a document is opened</p>
      </section>

      <hr />

      <!--
        The capability set has to be laid out. A feature vanishing unexplained is
        more confusing than a feature that is useless — saying what is on, what is
        off and why keeps it from looking like a bug.
      -->
      <section class="row row--stack">
        <span class="row-label">Capabilities for this document</span>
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
        <span>Space between CJK and Latin</span>
      </label>
      <label class="toggle">
        <input v-model="prefs.codeWrap" type="checkbox" />
        <span>Wrap code blocks</span>
      </label>
      <label class="toggle" title="CommonMark folds a single newline inside a paragraph into a space; tick to keep the source breaks">
        <input v-model="prefs.preserveLineBreaks" type="checkbox" />
        <span>Preserve line breaks in paragraphs</span>
      </label>
      <!-- Without manual marks this switch has nothing to act on -->
      <label v-if="can('sectionMarks')" class="toggle">
        <input v-model="prefs.autoCollapseRead" type="checkbox" />
        <span>Collapse a section when marked read</span>
      </label>

      <hr />

      <button class="danger" @click="reset">Clear reading state for this document</button>
    </div>
  </div>
</template>

<style scoped>
.settings-layer {
  position: fixed;
  inset: 0;
  z-index: 55;
}

.settings {
  position: absolute;
  top: calc(var(--topbar-height) + 6px);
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
