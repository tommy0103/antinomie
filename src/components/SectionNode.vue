<script setup lang="ts">
import { computed } from 'vue'
import MarkdownRender from 'markstream-vue'
import type { Section } from '../core/types'
import { formatReadingTime, formatVolume } from '../core/stats'
import { cycleStatus, isCollapsed, statusOf, toggleCollapse } from '../state/useReadState'
import { can } from '../state/useDocument'
import { renderProps } from '../render/renderProps'
import { cursorId } from '../state/useUi'

const props = defineProps<{
  section: Section
  /** Top-level sections render as their own drawer; nested ones only get a light level marker */
  isTop?: boolean
}>()

const collapsed = computed(() => isCollapsed(props.section.id))
const status = computed(() => statusOf(props.section.id))
const isCursor = computed(() => cursorId.value === props.section.id)
const hasChildren = computed(() => props.section.children.length > 0)

const summary = computed(() => {
  const s = props.section.stats
  const bits = [formatReadingTime(s.readingMinutes), formatVolume(s)]
  if (s.tables) bits.push(`${s.tables} tables`)
  if (s.codeBlocks) bits.push(`${s.codeBlocks} code`)
  return bits
})

function onToggle() {
  toggleCollapse(props.section.id)
  cursorId.value = props.section.id
}

function onCycleStatus(event: MouseEvent) {
  event.stopPropagation()
  cycleStatus(props.section.id)
  cursorId.value = props.section.id
}
</script>

<template>
  <section
    :id="`section-${section.id}`"
    class="section"
    :class="{ 'section--top': isTop, 'section--nested': !isTop }"
    :data-status="status"
    :data-collapsed="collapsed"
    :data-cursor="isCursor"
    :data-pseudo="section.isPseudo"
  >
    <header class="section-head" @click="onToggle">
      <!-- Manual marks only hold where a section is a task; absent on prose documents -->
      <button
        v-if="can('sectionMarks')"
        class="status-dot"
        :data-status="status"
        :title="status === 'unread' ? 'Mark as read' : status === 'read' ? 'Mark as skipped' : 'Reset to unread'"
        @click="onCycleStatus"
      >
        <svg v-if="status === 'read'" viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
          <path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" stroke-width="2.1"
            stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <svg v-else-if="status === 'skipped'" viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
          <path d="M3.5 8h9" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" />
        </svg>
      </button>

      <span class="section-title">
        <span class="section-title-text">{{ section.title }}</span>
        <span v-if="section.marks.stars" class="stars" :title="`Priority ${section.marks.stars}`">
          <span v-for="n in section.marks.stars" :key="n">★</span>
        </span>
        <span v-if="section.marks.note" class="note">{{ section.marks.note }}</span>
        <span v-if="section.marks.optional" class="tag-optional">optional</span>
      </span>

      <span class="section-meta meta">
        <span v-if="hasChildren && collapsed" class="child-count">{{ section.children.length }} sub</span>
        <span v-for="bit in summary" :key="bit">{{ bit }}</span>
      </span>

      <span class="caret" :data-collapsed="collapsed" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="10" height="10">
          <path d="M5 3.5L10 8l-5 4.5" fill="none" stroke="currentColor" stroke-width="1.8"
            stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </span>
    </header>

    <div v-if="!collapsed" class="section-body">
      <div v-if="section.body" v-autospace v-refs v-code-copy class="prose">
        <MarkdownRender :content="section.body" v-bind="renderProps" />
      </div>

      <div v-if="hasChildren" class="section-children">
        <SectionNode v-for="child in section.children" :key="child.id" :section="child" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.section {
  scroll-margin-top: calc(var(--topbar-height) + 14px);
}

.section--top {
  border-bottom: 1px solid var(--rule);
}

.section--top:last-child {
  border-bottom: none;
}

/* ---------- Heading row ---------- */

.section-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 13px 14px 13px 10px;
  cursor: pointer;
  border-radius: var(--radius);
  transition: background 0.1s ease;
}

.section-head:hover {
  background: var(--paper-sunken);
}

.section--nested > .section-head {
  padding: 7px 10px 7px 8px;
}

/* Cursor section: a thin left marker rather than a background, so it does not
   clash with the read state */
.section[data-cursor='true'] > .section-head {
  box-shadow: inset 2px 0 0 var(--accent);
}

/* Read sections lose visual weight but are not hidden — they are still part of the document */
.section[data-status='read'] > .section-head .section-title-text,
.section[data-status='skipped'] > .section-head .section-title-text {
  color: var(--ink-faint);
}

.section[data-status='skipped'] > .section-head .section-title-text {
  text-decoration: line-through;
  text-decoration-color: var(--ink-ghost);
}

/* ---------- Status dot ---------- */

.status-dot {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  border: 1.5px solid var(--rule-strong);
  color: transparent;
  transition: all 0.12s ease;
  align-self: center;
}

.status-dot:hover {
  border-color: var(--accent-soft);
  background: var(--accent-wash);
}

.status-dot[data-status='read'] {
  background: var(--read);
  border-color: var(--read);
  color: var(--paper-raised);
}

.status-dot[data-status='skipped'] {
  background: var(--skipped-wash);
  border-color: var(--skipped);
  color: var(--skipped);
}

/* ---------- Title ---------- */

.section-title {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 7px;
}

.section-title-text {
  font-family: var(--font-serif);
  font-size: 16.5px;
  font-weight: 600;
  line-height: 1.45;
  color: var(--ink);
  text-wrap: pretty;
}

.section--nested .section-title-text {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink-soft);
}

/* A pseudo-heading is not a heading in the source, and should not look like one */
.section[data-pseudo='true'] > .section-head .section-title-text {
  font-family: var(--font-sans);
  font-size: 12.5px;
  font-weight: 640;
  letter-spacing: 0.045em;
  color: var(--ink-faint);
}

.stars {
  color: var(--star);
  font-size: 11px;
  letter-spacing: -0.5px;
}

.note {
  font-family: var(--font-sans);
  font-size: 11.5px;
  color: var(--accent);
  background: var(--accent-wash);
  padding: 1px 6px;
  border-radius: 999px;
}

.tag-optional {
  font-family: var(--font-sans);
  font-size: 11px;
  color: var(--ink-faint);
  border: 1px solid var(--rule);
  padding: 0 5px;
  border-radius: 3px;
}

/* ---------- Metadata ---------- */

.section-meta {
  flex: none;
  display: flex;
  gap: 10px;
  opacity: 0.85;
}

.section--nested .section-meta {
  font-size: 10.5px;
}

.child-count {
  color: var(--ink-soft);
}

@media (max-width: 720px) {
  .section-meta span:not(.child-count) {
    display: none;
  }
}

.caret {
  flex: none;
  display: inline-flex;
  color: var(--ink-ghost);
  transition: transform 0.15s ease;
  align-self: center;
}

.caret[data-collapsed='false'] {
  transform: rotate(90deg);
}

/* ---------- Body ---------- */

.section-body {
  padding: 0 14px 18px 34px;
}

.section--nested > .section-body {
  padding: 0 0 6px 18px;
  border-left: 1px solid var(--rule);
  margin-left: 16px;
}

.section-children {
  margin-top: 4px;
}
</style>
