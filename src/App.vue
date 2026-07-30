<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import FacetView from './components/FacetView.vue'
import InlineExpansion from './components/InlineExpansion.vue'
import ReferenceCard from './components/ReferenceCard.vue'
import NavBack from './components/NavBack.vue'
import FocusView from './components/FocusView.vue'
import ItemPanel from './components/ItemPanel.vue'
import OutlineRail from './components/OutlineRail.vue'
import ReaderView from './components/ReaderView.vue'
import SearchOverlay from './components/SearchOverlay.vue'
import SettingsPopover from './components/SettingsPopover.vue'
import ShortcutHelp from './components/ShortcutHelp.vue'
import DemoBar from './components/DemoBar.vue'
import TopBar from './components/TopBar.vue'
import { isMarkdownFile } from './platform/fileAdapter'
import { can, docStructure, facets, isLoading, loadError, openBuiltin, openFile } from './state/useDocument'
import {
  firstUnsettled,
  furthestProgress,
  furthestSection,
  progressOf,
  setAllCollapsed,
  setCollapsed,
  setStatus,
  toggleCollapse,
} from './state/useReadState'
import { prefs } from './state/usePrefs'
import {
  activeFacet,
  closeOverlays,
  cursorId,
  focusMode,
  helpOpen,
  navigableSections,
  scrollToSection,
  searchOpen,
  settingsOpen,
  topSectionOf,
} from './state/useUi'
import { canGoBack, collapseAllExpansions, expansions, goBack } from './state/useReferences'

const fileInput = ref<HTMLInputElement | null>(null)
const dragging = ref(false)

const sections = computed(() => docStructure.value?.sections ?? [])
const navigable = computed(() => navigableSections(sections.value))

/* ------------------------------------------------------------------
 * Loading
 * ------------------------------------------------------------------ */

onMounted(() => {
  void openBuiltin()
})

// After opening, land on the first unhandled section — that is "resume".
// A fresh document does not jump, so the title and preamble are seen first.
watch(docStructure, (structure) => {
  if (!structure) return
  // Where "resume" comes from depends on whether this document has manual marks:
  // with marks → first unhandled section; without → furthest point reached
  const marks = can('sectionMarks')
  const progress = marks ? progressOf(structure.sections) : furthestProgress(structure.sections)
  const next = marks ? firstUnsettled(structure.sections) : furthestSection(structure.sections)
  cursorId.value = next?.id ?? structure.sections[0]?.id ?? null
  if (progress.settled > 0 && next) {
    requestAnimationFrame(() => scrollToSection(next.id, 'auto'))
  }
})

function pickFile() {
  fileInput.value?.click()
}

async function onFileChosen(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (file) await openFile(file)
  ;(event.target as HTMLInputElement).value = ''
}

function onDragOver(event: DragEvent) {
  event.preventDefault()
  dragging.value = true
}

function onDragLeave(event: DragEvent) {
  if (event.currentTarget === event.target) dragging.value = false
}

async function onDrop(event: DragEvent) {
  event.preventDefault()
  dragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file && isMarkdownFile(file)) await openFile(file)
}

/* ------------------------------------------------------------------
 * Keyboard
 * ------------------------------------------------------------------ */

function moveCursor(delta: number) {
  const list = navigable.value
  if (!list.length) return
  const index = list.findIndex((s) => s.id === cursorId.value)
  const next = list[Math.min(Math.max(index + delta, 0), list.length - 1)] ?? list[0]
  cursorId.value = next.id
  scrollToSection(next.id)
}

function jumpToUnread() {
  const next = can('sectionMarks')
    ? firstUnsettled(sections.value)
    : furthestSection(sections.value)
  if (next) {
    cursorId.value = next.id
    scrollToSection(next.id)
  }
}

function markCursor(status: 'read' | 'skipped') {
  if (!cursorId.value) return
  setStatus(cursorId.value, status)
  // Advance after handling a section, so marking several in a row needs no arrow keys
  const list = navigable.value
  const index = list.findIndex((s) => s.id === cursorId.value)
  const next = list[index + 1]
  if (next) {
    cursorId.value = next.id
    scrollToSection(next.id)
  }
}

function enterFocus() {
  const top = topSectionOf(sections.value, cursorId.value)
  if (!top) return
  cursorId.value = top.id
  activeFacet.value = null
  focusMode.value = true
}

function moveFocus(delta: number) {
  const list = sections.value
  const at = list.findIndex((s) => s.id === cursorId.value)
  const next = list[at + delta]
  if (next) {
    cursorId.value = next.id
    document.querySelector('.focus-scroll')?.scrollTo({ top: 0 })
  }
}

function settleFocus(next: 'read' | 'skipped') {
  if (!cursorId.value) return
  setStatus(cursorId.value, next)
  const list = sections.value
  const at = list.findIndex((s) => s.id === cursorId.value)
  if (at + 1 < list.length) moveFocus(1)
  else focusMode.value = false
}

function cycleFacet() {
  if (!facets.value.length) return
  const index = facets.value.findIndex((f) => f.key === activeFacet.value)
  activeFacet.value = index + 1 >= facets.value.length ? null : facets.value[index + 1].key
}

function onKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)

  if (event.key === 'Escape') {
    if (searchOpen.value || helpOpen.value || settingsOpen.value) closeOverlays()
    else if (expansions.value.length) collapseAllExpansions()
    else if (focusMode.value) focusMode.value = false
    else if (activeFacet.value) activeFacet.value = null
    return
  }

  if (typing || event.metaKey || event.ctrlKey || event.altKey) return
  if (searchOpen.value || helpOpen.value) return

  const structure = docStructure.value

  // Focus mode has its own key set: navigation moves by top-level section, and
  // marking advances automatically
  if (focusMode.value) {
    switch (event.key) {
      case ' ': {
        // Space pages down. The prose lives in its own scroll container, and the
        // browser's default paging never reaches it while that container lacks
        // focus — so take it over explicitly, or space would do nothing at all.
        event.preventDefault()
        const scroller = document.querySelector('.focus-scroll')
        scroller?.scrollBy({ top: scroller.clientHeight * 0.85, behavior: 'smooth' })
        break
      }
      case 'j':
      case 'n':
        event.preventDefault()
        moveFocus(1)
        break
      case 'k':
      case 'p':
        event.preventDefault()
        moveFocus(-1)
        break
      case 'x':
        event.preventDefault()
        settleFocus('read')
        break
      case 's':
        event.preventDefault()
        settleFocus('skipped')
        break
      case 't':
        prefs.theme = prefs.theme === 'paper' ? 'dark' : 'paper'
        break
      case '?':
        event.preventDefault()
        helpOpen.value = true
        break
    }
    return
  }

  switch (event.key) {
    case 'j':
      event.preventDefault()
      moveCursor(1)
      break
    case 'k':
      event.preventDefault()
      moveCursor(-1)
      break
    case 'n':
      event.preventDefault()
      jumpToUnread()
      break
    case ' ':
      if (cursorId.value) {
        event.preventDefault()
        toggleCollapse(cursorId.value)
      }
      break
    case 'x':
      if (can('sectionMarks')) {
        event.preventDefault()
        markCursor('read')
      }
      break
    case 's':
      if (can('sectionMarks')) {
        event.preventDefault()
        markCursor('skipped')
      }
      break
    case 'e':
      if (structure) setAllCollapsed(structure.flat, structure.sections, false)
      break
    case 'c':
      if (structure) setAllCollapsed(structure.flat, structure.sections, true)
      break
    case 'o':
      prefs.outlineVisible = !prefs.outlineVisible
      break
    case 'l':
      if (can('checklist')) prefs.panelVisible = !prefs.panelVisible
      break
    case 'Backspace':
      // Return after following a reference — to the exact scroll offset, not the
      // top of the section
      if (canGoBack()) {
        event.preventDefault()
        goBack()
      }
      break
    case 'f':
      event.preventDefault()
      cycleFacet()
      break
    case 'Enter':
      event.preventDefault()
      enterFocus()
      break
    case 't':
      prefs.theme = prefs.theme === 'paper' ? 'dark' : 'paper'
      break
    case '/':
      event.preventDefault()
      searchOpen.value = true
      break
    case '?':
      event.preventDefault()
      helpOpen.value = true
      break
    case 'g':
      document.querySelector('.reader')?.scrollTo({ top: 0, behavior: 'smooth' })
      cursorId.value = sections.value[0]?.id ?? null
      break
    case 'G': {
      const last = sections.value[sections.value.length - 1]
      if (last) {
        cursorId.value = last.id
        scrollToSection(last.id)
      }
      break
    }
    default: {
      if (/^[1-9]$/.test(event.key)) {
        const section = sections.value[Number(event.key) - 1]
        if (section) {
          cursorId.value = section.id
          setCollapsed(section.id, false)
          scrollToSection(section.id)
        }
      }
    }
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="app" @dragover="onDragOver" @dragleave="onDragLeave" @drop="onDrop">
    <!-- Focus mode drops the top bar: facet chips and tool buttons are all
         distraction there, and exit, position and progress are already carried
         by FocusView's own thin bar -->
    <!-- Demo scaffolding, kept visually outside the reader's own chrome -->
    <DemoBar v-if="!focusMode" @open-file="pickFile" @explain="settingsOpen = true" />

    <TopBar v-if="!focusMode" />

    <div
      class="app-body"
      :data-rail="prefs.outlineVisible && !focusMode ? 'shown' : 'hidden'"
      :data-panel="can('checklist') && prefs.panelVisible && !focusMode ? 'shown' : 'hidden'"
    >
      <OutlineRail v-show="prefs.outlineVisible && !focusMode" />

      <main class="app-main">
        <p v-if="loadError" class="state-message">载入失败：{{ loadError }}</p>
        <p v-else-if="isLoading && !docStructure" class="state-message meta">正在解析…</p>
        <FocusView v-else-if="focusMode" />
        <FacetView v-else-if="activeFacet" />
        <ReaderView v-else />
      </main>

  
      <ItemPanel v-show="can('checklist') && prefs.panelVisible && !focusMode" />
    </div>

    <InlineExpansion />
    <NavBack />
    <ReferenceCard />
    <SearchOverlay />
    <ShortcutHelp />
    <SettingsPopover />

    <div v-if="dragging" class="drop-hint">
      <div class="drop-card">松开以打开这份 Markdown</div>
    </div>

    <input
      ref="fileInput"
      type="file"
      accept=".md,.markdown,.mdown,.mkd,.txt,text/markdown"
      class="sr-only"
      @change="onFileChosen"
    />
  </div>
</template>

<style scoped>
.app-main {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.state-message {
  padding: 40px;
  text-align: center;
}

.drop-hint {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--paper) 78%, transparent);
  backdrop-filter: blur(4px);
  pointer-events: none;
}

.drop-card {
  padding: 22px 34px;
  border: 2px dashed var(--accent-soft);
  border-radius: var(--radius-lg);
  background: var(--paper-raised);
  font-family: var(--font-serif);
  font-size: 16px;
  color: var(--accent);
  box-shadow: var(--shadow-md);
}
</style>
