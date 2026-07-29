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
 * Focus mode: render one section at a time.
 *
 * Three deliberate choices:
 *
 * 1. **Only the current section is rendered**, rather than dimming the rest.
 *    Dimmed text still occupies the field of view and still competes for
 *    attention; not rendering is the only way it truly is not there.
 * 2. **The whole subtree's source is rendered** (section.content) rather than
 *    reusing the main view's per-section folding. Focus mode wants one
 *    continuous read with a beginning and an end, not another set of drawers.
 * 3. **The bottom is an action, not a scrollbar.** Press once when done: mark it
 *    read and move on — turning infinite scroll into a bounded loop where every
 *    round has a definite start, end and outcome.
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

/** Advance automatically after done/skip — the step that makes it a loop */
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
      <button class="focus-exit" title="Back to outline (Esc)" @click="focusMode = false">
        ← Outline
      </button>

      <div class="focus-pos meta">
        {{ index + 1 }} / {{ sections.length }}
        <span class="dot">·</span>
        {{ formatReadingTime(current.stats.readingMinutes) }}
        <span class="dot">·</span>
        {{ formatVolume(current.stats) }}
      </div>


      <div class="focus-track" :title="`${progress.settled}/${progress.total} handled`">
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
          The end of the prose is the finish line. Attention needs a goal
          gradient, and having one is the entire point of reading a section at a
          time rather than scrolling forever.
        -->
        <!--
          The finish-line action is scenario-dependent too. "Done / skip" is a
          to-do metaphor and only holds where the section is a task; on a prose
          document those two buttons do not parse, and the only thing to do at
          the end is move on.
        -->
        <footer class="focus-end">
          <div v-if="can('sectionMarks')" class="focus-actions">
            <button class="act act--primary" @click="settle('read')">
              Done
              <span class="act-key">x</span>
            </button>
            <button class="act" @click="settle('skipped')">
              Skip
              <span class="act-key">s</span>
            </button>
          </div>
          <div v-else class="focus-actions">
            <button class="act act--primary" :disabled="index >= sections.length - 1" @click="go(1)">
              Next section
              <span class="act-key">j</span>
            </button>
          </div>
          <p v-if="can('sectionMarks') && status !== 'unread'" class="meta focus-status">
            Marked as {{ status === 'read' ? 'read' : 'skipped' }}
          </p>
        </footer>
      </article>
    </div>

    <nav class="focus-nav">
      <button :disabled="index <= 0" @click="go(-1)">
        <span class="kbd">k</span> Previous
      </button>
      <span class="focus-nav-title">{{ sections[index + 1]?.title ?? 'Last section' }}</span>
      <button :disabled="index >= sections.length - 1" @click="go(1)">
        Next <span class="kbd">j</span>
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

/* ---------- Top bar: position and progress, nothing else ---------- */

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

/* ---------- Body ---------- */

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

/* ---------- Finish line ---------- */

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

/* ---------- Bottom navigation ---------- */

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
