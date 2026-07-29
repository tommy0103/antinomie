<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatReadingTime } from '../core/stats'
import type { Section } from '../core/types'
import { docStructure } from '../state/useDocument'
import {
  firstUnsettled,
  furthestProgress,
  furthestSection,
  isCollapsed,
  progressOf,
  setAllCollapsed,
  statusOf,
} from '../state/useReadState'
import { can } from '../state/useDocument'
import { cursorId, scrollToSection, visibleId } from '../state/useUi'

const onlyUnread = ref(false)

const sections = computed(() => docStructure.value?.sections ?? [])
const progress = computed(() =>
  can('sectionMarks') ? progressOf(sections.value) : furthestProgress(sections.value),
)

const rows = computed(() => {
  const out: Array<{ section: Section; depth: number }> = []
  for (const section of sections.value) {
    if (onlyUnread.value && statusOf(section.id) !== 'unread') continue
    out.push({ section, depth: 0 })
    // Children appear in the outline only while their parent is expanded: the
    // outline mirrors the document's current shape, not its full extent
    if (!isCollapsed(section.id)) {
      for (const child of section.children) out.push({ section: child, depth: 1 })
    }
  }
  return out
})

const activeId = computed(() => cursorId.value ?? visibleId.value)

function go(section: Section) {
  cursorId.value = section.id
  scrollToSection(section.id)
}

function resume() {
  // With marks: jump to the first unhandled section. Without: to the furthest reached.
  const next = can('sectionMarks')
    ? firstUnsettled(sections.value)
    : furthestSection(sections.value)
  if (next) go(next)
}

function toggleAll(collapse: boolean) {
  const structure = docStructure.value
  if (structure) setAllCollapsed(structure.flat, structure.sections, collapse)
}
</script>

<template>
  <aside class="rail">
    <div class="rail-head">
      <div class="rail-progress">
        <span class="rail-progress-num">{{ progress.settled }}</span>
        <span class="meta">/ {{ progress.total }}</span>
        <span v-if="can('sectionMarks') && progress.skipped" class="meta rail-skipped">
          {{ progress.skipped }} skipped
        </span>
      </div>
      <button v-if="progress.settled < progress.total" class="resume" @click="resume">
        Resume →
      </button>
      <p v-else class="meta rail-done">All done</p>
    </div>

    <div class="rail-tools">
      <!-- "Unread only" depends on manual marks; without them there is no such thing as unread -->
      <button v-if="can('sectionMarks')" class="chip chip--mini" :data-active="onlyUnread"
        @click="onlyUnread = !onlyUnread">
        Unread only
      </button>
      <span class="rail-tools-spacer" />
      <button class="mini-link" title="Collapse all" @click="toggleAll(true)">Collapse</button>
      <button class="mini-link" title="Expand all" @click="toggleAll(false)">Expand</button>
    </div>

    <nav class="rail-list">
      <button
        v-for="row in rows"
        :key="row.section.id"
        class="rail-row"
        :data-depth="row.depth"
        :data-active="activeId === row.section.id"
        :data-status="statusOf(row.section.id)"
        :data-pseudo="row.section.isPseudo"
        @click="go(row.section)"
      >
        <span v-if="can('sectionMarks')" class="rail-dot" :data-status="statusOf(row.section.id)" />
        <span class="rail-title">{{ row.section.title }}</span>
        <span v-if="row.section.marks.stars" class="rail-stars">
          {{ '★'.repeat(row.section.marks.stars) }}
        </span>
        <span v-if="row.depth === 0" class="rail-time meta">
          {{ formatReadingTime(row.section.stats.readingMinutes) }}
        </span>
      </button>

      <p v-if="!rows.length" class="rail-empty meta">No matching sections</p>
    </nav>
  </aside>
</template>

<style scoped>
.rail {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--rule);
  background: color-mix(in srgb, var(--paper-sunken) 45%, var(--paper));
  overflow: hidden;
}

.rail-head {
  padding: 14px 14px 10px;
  border-bottom: 1px solid var(--rule);
}

.rail-progress {
  display: flex;
  align-items: baseline;
  gap: 5px;
}

.rail-progress-num {
  font-family: var(--font-serif);
  font-size: 21px;
  font-weight: 600;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.rail-skipped {
  margin-left: auto;
}

.resume {
  margin-top: 7px;
  font-size: 12px;
  color: var(--accent);
}

.resume:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.rail-done {
  margin: 7px 0 0;
  color: var(--read);
}

.rail-tools {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--rule);
}

.chip--mini {
  height: 21px;
  font-size: 11px;
  padding: 0 8px;
}

.rail-tools-spacer {
  flex: 1;
}

.mini-link {
  font-size: 11px;
  color: var(--ink-faint);
  padding: 2px 4px;
  border-radius: 3px;
}

.mini-link:hover {
  color: var(--ink);
  background: var(--paper-sunken);
}

.rail-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px 6px 24px;
}

.rail-row {
  display: flex;
  align-items: baseline;
  gap: 7px;
  width: 100%;
  padding: 5px 8px;
  border-radius: var(--radius-sm);
  text-align: left;
  color: var(--ink-soft);
  font-size: 12.5px;
  line-height: 1.5;
  transition: background 0.1s ease, color 0.1s ease;
}

.rail-row:hover {
  background: var(--paper-sunken);
  color: var(--ink);
}

.rail-row[data-active='true'] {
  background: var(--accent-wash);
  color: var(--accent);
}

.rail-row[data-depth='1'] {
  padding-left: 22px;
  font-size: 11.5px;
  color: var(--ink-faint);
}

.rail-row[data-pseudo='true'] .rail-title {
  font-family: var(--font-sans);
  letter-spacing: 0.03em;
}

.rail-row[data-status='read'] .rail-title,
.rail-row[data-status='skipped'] .rail-title {
  color: var(--ink-ghost);
}

.rail-row[data-status='skipped'] .rail-title {
  text-decoration: line-through;
}

.rail-dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  border: 1px solid var(--rule-strong);
  align-self: center;
}

.rail-dot[data-status='read'] {
  background: var(--read);
  border-color: var(--read);
}

.rail-dot[data-status='skipped'] {
  background: var(--skipped);
  border-color: var(--skipped);
}

.rail-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rail-stars {
  flex: none;
  font-size: 9px;
  color: var(--star);
}

.rail-time {
  flex: none;
  font-size: 10.5px;
}

.rail-empty {
  padding: 16px 10px;
  text-align: center;
}
</style>
