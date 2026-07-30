<script setup lang="ts">
import { computed } from 'vue'
import { can, docStructure, document as loadedDoc, facets } from '../state/useDocument'
import { furthestProgress, progressOf } from '../state/useReadState'
import { prefs } from '../state/usePrefs'
import { activeFacet, cursorId, focusMode, helpOpen, searchOpen, settingsOpen, topSectionOf } from '../state/useUi'
import JudgeSwitch from './JudgeSwitch.vue'
import SampleSwitcher from './SampleSwitcher.vue'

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
      <button class="icon-button" :data-active="prefs.outlineVisible" title="大纲 (o)"
        @click="prefs.outlineVisible = !prefs.outlineVisible">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <path d="M2 4h12M2 8h8M2 12h10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </button>

      <SampleSwitcher @open-file="emit('open-file')" />
      <span class="topbar-sep" />
      <JudgeSwitch @explain="settingsOpen = true" />
    </div>

    <div class="topbar-center">
      <span v-if="loadedDoc" class="doc-name meta" :title="loadedDoc.name">{{ loadedDoc.name }}</span>
      <!--
        Facet chips. Only appear for documents with a detected repeated schema —
        a document without one should not be given a row of meaningless buttons.
      -->
      <template v-if="facets.length">
        <span class="facet-label meta">只看</span>
        <button
          v-for="facet in facets"
          :key="facet.key"
          class="chip"
          :data-active="activeFacet === facet.key"
          :title="`${facet.count}/${docStructure?.sections.length ?? 0} 节含此字段`"
          @click="pickFacet(facet.key)"
        >
          {{ facet.label }}
          <span class="facet-count">{{ facet.count }}</span>
        </button>
        <button v-if="activeFacet" class="chip chip--clear" @click="pickFacet(null)">回到全文</button>
      </template>
    </div>

    <div class="topbar-right">
      <div v-if="can('progress')" class="progress" :title="can('sectionMarks')
          ? `已读 ${progress.read} · 跳过 ${progress.skipped} · 共 ${progress.total}`
          : `读到第 ${progress.settled} 节 · 共 ${progress.total} 节`"
>
        <span class="progress-text meta">{{ progress.settled }}/{{ progress.total }} 节</span>
        <span class="progress-track">
          <span class="progress-fill" :style="{ width: `${progress.ratio * 100}%` }" />
        </span>
      </div>

      <button class="icon-button" title="专注模式：一次只读一节 (Enter)" @click="enterFocus">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <circle cx="8" cy="8" r="5.4" fill="none" stroke="currentColor" stroke-width="1.5" />
          <circle cx="8" cy="8" r="1.8" fill="currentColor" />
        </svg>
      </button>

      <button class="icon-button" title="搜索 (/)" @click="searchOpen = true">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </button>

      <!-- Item checking only holds where items are tasks; entirely absent on prose documents -->
      <button v-if="can('checklist')" class="icon-button" :data-active="prefs.panelVisible" title="条目清单 (l)"
        @click="prefs.panelVisible = !prefs.panelVisible">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <path d="M3 4.5l1.4 1.4L7 3.3M3 11.5l1.4 1.4L7 10.3M9.5 5h4M9.5 12h4"
            fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>


      <button class="icon-button" :data-active="settingsOpen" title="阅读设置"
        @click="settingsOpen = !settingsOpen">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          <circle cx="5.5" cy="4.5" r="1.6" fill="var(--paper)" stroke="currentColor" stroke-width="1.3" />
          <circle cx="10" cy="8" r="1.6" fill="var(--paper)" stroke="currentColor" stroke-width="1.3" />
          <circle cx="6.5" cy="11.5" r="1.6" fill="var(--paper)" stroke="currentColor" stroke-width="1.3" />
        </svg>
      </button>

      <button class="icon-button" title="快捷键 (?)" @click="helpOpen = true">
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

.topbar-sep {
  width: 1px;
  height: 14px;
  background: var(--rule);
  margin: 0 4px;
  flex: none;
}

.doc-name {
  flex: none;
  font-family: var(--font-mono);
  font-size: 11px;
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.7;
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
