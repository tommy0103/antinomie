<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { search, totalMatches } from '../core/search'
import { docStructure } from '../state/useDocument'
import { revealSection } from '../state/useReadState'
import { activeFacet, cursorId, scrollToSection, searchOpen, searchQuery } from '../state/useUi'

const input = ref<HTMLInputElement | null>(null)
const selected = ref(0)

const hits = computed(() => (docStructure.value ? search(docStructure.value, searchQuery.value) : []))
const total = computed(() => totalMatches(hits.value))

watch(searchOpen, async (open) => {
  if (open) {
    await nextTick()
    input.value?.focus()
    input.value?.select()
  }
})

watch(searchQuery, () => {
  selected.value = 0
})

function pick(index: number) {
  const hit = hits.value[index]
  if (!hit) return
  const structure = docStructure.value
  if (!structure) return

  activeFacet.value = null
  if (hit.section) {
    // The hit may sit inside a collapsed section; expand it and its ancestors first
    revealSection(hit.section, structure.flat)
    cursorId.value = hit.section.id
    nextTick(() => scrollToSection(hit.section!.id, 'auto'))
  } else {
    document.querySelector('.reader')?.scrollTo({ top: 0 })
  }
  searchOpen.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || (event.key === 'n' && event.ctrlKey)) {
    event.preventDefault()
    selected.value = Math.min(selected.value + 1, hits.value.length - 1)
  } else if (event.key === 'ArrowUp' || (event.key === 'p' && event.ctrlKey)) {
    event.preventDefault()
    selected.value = Math.max(selected.value - 1, 0)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    pick(selected.value)
  }
}
</script>

<template>
  <div v-if="searchOpen" class="overlay-backdrop" @click.self="searchOpen = false">
    <div class="search">
      <div class="search-field">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" class="search-icon">
          <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
        <input
          ref="input"
          v-model="searchQuery"
          type="text"
          placeholder="Search…"
          spellcheck="false"
          @keydown="onKeydown"
        />
        <span v-if="searchQuery" class="meta search-count">{{ total }} in {{ hits.length }} sections</span>
      </div>

      <div v-if="searchQuery" class="search-results">
        <button
          v-for="(hit, index) in hits"
          :key="hit.section?.id ?? 'lead'"
          class="hit-row"
          :data-selected="index === selected"
          @click="pick(index)"
          @mouseenter="selected = index"
        >
          <div class="hit-head">
            <span class="hit-title">{{ hit.title }}</span>
            <span class="meta">{{ hit.count }}</span>
          </div>
          <p v-for="(snippet, i) in hit.snippets" :key="i" class="hit-snippet">
            {{ snippet.before }}<mark>{{ snippet.match }}</mark>{{ snippet.after }}
          </p>
        </button>

        <p v-if="!hits.length" class="search-empty meta">No matches</p>
      </div>

      <footer class="search-foot meta">
        <span><span class="kbd">↑</span><span class="kbd">↓</span> select</span>
        <span><span class="kbd">↵</span> go and expand</span>
        <span><span class="kbd">esc</span> close</span>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.search {
  width: min(640px, 100%);
  background: var(--paper-raised);
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  max-height: 70vh;
}

.search-field {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--rule);
}

.search-icon {
  color: var(--ink-ghost);
  flex: none;
}

.search-field input {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  font-family: var(--font-serif);
  font-size: 16px;
  color: var(--ink);
}

.search-field input::placeholder {
  color: var(--ink-ghost);
}

.search-count {
  flex: none;
}

.search-results {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 5px;
}

.hit-row {
  display: block;
  width: 100%;
  text-align: left;
  padding: 8px 10px;
  border-radius: var(--radius);
}

.hit-row[data-selected='true'] {
  background: var(--accent-wash);
}

.hit-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.hit-title {
  font-family: var(--font-serif);
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink);
}

.hit-snippet {
  margin: 3px 0 0;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--ink-faint);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hit-snippet mark {
  background: var(--mark);
  color: var(--mark-ink);
  border-radius: 2px;
  padding: 0 1px;
}

.search-empty {
  padding: 22px;
  text-align: center;
}

.search-foot {
  display: flex;
  gap: 14px;
  padding: 8px 14px;
  border-top: 1px solid var(--rule);
  background: var(--paper-sunken);
}

.search-foot .kbd {
  margin-right: 3px;
}
</style>
