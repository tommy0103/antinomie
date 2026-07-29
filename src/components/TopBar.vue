<script setup lang="ts">
import { computed } from 'vue'
import { can, docStructure, document as loadedDoc, facets } from '../state/useDocument'
import { furthestProgress, progressOf } from '../state/useReadState'
import { prefs } from '../state/usePrefs'
import { activeFacet, cursorId, focusMode, helpOpen, searchOpen, settingsOpen, topSectionOf } from '../state/useUi'

const emit = defineEmits<{ (e: 'open-file'): void; (e: 'reset'): void }>()

// With manual marks, progress comes from them; otherwise from the furthest point
// reached. Both are real progress, just from different sources — the absence of
// ticking should not pin the display at 0 forever.
const progress = computed(() => {
  const sections = docStructure.value?.sections ?? []
  return can('sectionMarks') ? progressOf(sections) : furthestProgress(sections)
})

function pickFacet(key: string | null) {
  activeFacet.value = activeFacet.value === key ? null : key
}

function enterFocus() {
  const top = topSectionOf(docStructure.value?.sections ?? [], cursorId.value)
  if (!top) return
  cursorId.value = top.id
  activeFacet.value = null
  focusMode.value = true
}
</script>

<template>
  <header class="topbar">
    <div class="topbar-left">
      <button class="icon-button" :data-active="prefs.outlineVisible" title="Outline (o)"
        @click="prefs.outlineVisible = !prefs.outlineVisible">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <path d="M2 4h12M2 8h8M2 12h10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </button>

      <button class="doc-name" :title="loadedDoc?.name" @click="emit('open-file')">
        {{ loadedDoc?.name ?? 'No document' }}
      </button>
    </div>

    <div class="topbar-center">
      <!--
        Facet chips. Only appear for documents with a detected repeated schema —
        a document without one should not be given a row of meaningless buttons.
      -->
      <template v-if="facets.length">
        <span class="facet-label meta">Only</span>
        <button
          v-for="facet in facets"
          :key="facet.key"
          class="chip"
          :data-active="activeFacet === facet.key"
          :title="`${facet.count}/${docStructure?.sections.length ?? 0} sections have this field`"
          @click="pickFacet(facet.key)"
        >
          {{ facet.label }}
          <span class="facet-count">{{ facet.count }}</span>
        </button>
        <button v-if="activeFacet" class="chip chip--clear" @click="pickFacet(null)">Back to full text</button>
      </template>
    </div>

    <div class="topbar-right">
      <div class="progress" :title="can('sectionMarks')
          ? `${progress.read} read · ${progress.skipped} skipped · ${progress.total} total`
          : `reached section ${progress.settled} of ${progress.total}`"
>
        <span class="progress-text meta">{{ progress.settled }}/{{ progress.total }}</span>
        <span class="progress-track">
          <span class="progress-fill" :style="{ width: `${progress.ratio * 100}%` }" />
        </span>
      </div>

      <button class="icon-button" title="Focus mode: one section at a time (Enter)" @click="enterFocus">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <circle cx="8" cy="8" r="5.4" fill="none" stroke="currentColor" stroke-width="1.5" />
          <circle cx="8" cy="8" r="1.8" fill="currentColor" />
        </svg>
      </button>

      <button class="icon-button" title="Search (/)" @click="searchOpen = true">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </button>

      <!-- Item checking only holds where items are tasks; entirely absent on prose documents -->
      <button v-if="can('checklist')" class="icon-button" :data-active="prefs.panelVisible" title="Item checklist (l)"
        @click="prefs.panelVisible = !prefs.panelVisible">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <path d="M3 4.5l1.4 1.4L7 3.3M3 11.5l1.4 1.4L7 10.3M9.5 5h4M9.5 12h4"
            fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>


      <button class="icon-button" :data-active="settingsOpen" title="Reading settings"
        @click="settingsOpen = !settingsOpen">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          <circle cx="5.5" cy="4.5" r="1.6" fill="var(--paper)" stroke="currentColor" stroke-width="1.3" />
          <circle cx="10" cy="8" r="1.6" fill="var(--paper)" stroke="currentColor" stroke-width="1.3" />
          <circle cx="6.5" cy="11.5" r="1.6" fill="var(--paper)" stroke="currentColor" stroke-width="1.3" />
        </svg>
      </button>

      <button class="icon-button" title="Keyboard shortcuts (?)" @click="helpOpen = true">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.4" />
          <path d="M6.3 6.2a1.8 1.8 0 113.1 1.2c-.6.5-1.4.8-1.4 1.7" fill="none" stroke="currentColor"
            stroke-width="1.4" stroke-linecap="round" />
          <circle cx="8" cy="11.4" r="0.85" fill="currentColor" />
        </svg>
      </button>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  display: flex;
  align-items: center;
  gap: 14px;
  height: var(--topbar-height);
  padding: 0 12px;
  border-bottom: 1px solid var(--rule);
  background: color-mix(in srgb, var(--paper) 88%, transparent);
  backdrop-filter: blur(8px);
  z-index: 40;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
  min-width: 0;
}

.doc-name {
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--ink-faint);
  padding: 3px 7px;
  border-radius: var(--radius-sm);
  max-width: 210px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.doc-name:hover {
  background: var(--paper-sunken);
  color: var(--ink);
}

.topbar-center {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}

.topbar-center::-webkit-scrollbar {
  display: none;
}

.facet-label {
  flex: none;
  letter-spacing: 0.08em;
}

.facet-count {
  font-family: var(--font-mono);
  font-size: 10px;
  opacity: 0.65;
}

.chip--clear {
  border-style: dashed;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
}

.progress {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-right: 6px;
}

.progress-track {
  display: block;
  width: 58px;
  height: 3px;
  border-radius: 2px;
  background: var(--rule);
  overflow: hidden;
}

.progress-fill {
  display: block;
  height: 100%;
  background: var(--read);
  transition: width 0.24s ease;
}

@media (max-width: 900px) {
  .progress-track,
  .doc-name {
    display: none;
  }
}
</style>
