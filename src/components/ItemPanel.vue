<script setup lang="ts">
import { computed, ref } from 'vue'
import { hostOf } from '../core/links'
import { itemGroups, items, links } from '../state/useDocument'
import { checkedCount, isChecked, toggleChecked } from '../state/useReadState'
import { activeFacet, cursorId, scrollToSection } from '../state/useUi'

/**
 * Item checklist panel.
 *
 * The sample carries seventy-odd bold-led list items — citations, terms, tasks.
 * They already form one checkable list, but get rendered as dozens of unrelated
 * lines. This gathers, groups and makes them checkable.
 */

type Filter = 'all' | 'todo' | 'linked'

const filter = ref<Filter>('all')

const groups = computed(() =>
  itemGroups.value
    .map((group) => ({
      ...group,
      subgroups: group.subgroups
        .map((sub) => ({
          ...sub,
          items: sub.items.filter((item) => {
            if (filter.value === 'todo') return !isChecked(item.id)
            if (filter.value === 'linked') return Boolean(item.url)
            return true
          }),
        }))
        .filter((sub) => sub.items.length),
    }))
    .filter((group) => group.subgroups.length),
)

const done = computed(() => checkedCount())

function goToSection(id: string | null) {
  if (!id) return
  activeFacet.value = null
  cursorId.value = id
  requestAnimationFrame(() => scrollToSection(id, 'auto'))
}
</script>

<template>
  <aside class="panel">
    <header class="panel-head">
      <h2 class="panel-title">Items</h2>
      <p class="meta">
        {{ items.length }} items · {{ done }} checked · {{ links.length }} with links
      </p>
      <div class="panel-filters">
        <button class="chip chip--mini" :data-active="filter === 'all'" @click="filter = 'all'">All</button>
        <button class="chip chip--mini" :data-active="filter === 'todo'" @click="filter = 'todo'">Unchecked</button>
        <button class="chip chip--mini" :data-active="filter === 'linked'" @click="filter = 'linked'">With links</button>
      </div>
    </header>

    <div class="panel-body">
      <section v-for="group in groups" :key="group.sectionId ?? 'lead'" class="group">
        <button class="group-head" @click="goToSection(group.sectionId)">
          {{ group.title }}
          <span class="meta">{{ group.total }}</span>
        </button>

        <div v-for="sub in group.subgroups" :key="sub.title" class="subgroup">
          <p class="subgroup-title">{{ sub.title }}</p>

          <div v-for="item in sub.items" :key="item.id" class="item" :data-checked="isChecked(item.id)">
            <button class="item-check" :data-checked="isChecked(item.id)" @click="toggleChecked(item.id)">
              <svg v-if="isChecked(item.id)" viewBox="0 0 16 16" width="9" height="9">
                <path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" stroke-width="2.4"
                  stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>

            <div class="item-main">
              <p class="item-label">
                {{ item.label }}
                <span v-if="item.year" class="item-year">{{ item.year }}</span>
              </p>
              <p v-if="item.detail" class="item-detail">{{ item.detail }}</p>
              <a v-if="item.url" class="item-url" :href="item.url" target="_blank" rel="noreferrer noopener">
                {{ hostOf(item.url) }} ↗
              </a>
            </div>
          </div>
        </div>
      </section>

      <p v-if="!groups.length" class="panel-empty meta">No matching items</p>
    </div>
  </aside>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-left: 1px solid var(--rule);
  background: color-mix(in srgb, var(--paper-sunken) 45%, var(--paper));
  overflow: hidden;
}

.panel-head {
  padding: 14px 14px 10px;
  border-bottom: 1px solid var(--rule);
}

.panel-title {
  font-family: var(--font-serif);
  font-size: 15px;
  font-weight: 600;
  margin: 0 0 3px;
}

.panel-filters {
  display: flex;
  gap: 5px;
  margin-top: 9px;
}

.chip--mini {
  height: 21px;
  font-size: 11px;
  padding: 0 8px;
}

.panel-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 0 28px;
}

.group {
  border-bottom: 1px solid var(--rule);
  padding: 8px 0 10px;
}

.group-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 4px 14px;
  font-family: var(--font-serif);
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  text-align: left;
}

.group-head:hover {
  color: var(--accent);
}

.subgroup {
  margin-top: 6px;
}

.subgroup-title {
  margin: 0;
  padding: 3px 14px;
  font-size: 10.5px;
  letter-spacing: 0.06em;
  color: var(--ink-ghost);
}

.item {
  display: flex;
  gap: 8px;
  padding: 5px 14px 5px 12px;
  transition: background 0.1s ease;
}

.item:hover {
  background: var(--paper-sunken);
}

.item[data-checked='true'] {
  opacity: 0.45;
}

.item-check {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  margin-top: 3px;
  border: 1.4px solid var(--rule-strong);
  border-radius: 3px;
  color: transparent;
}

.item-check:hover {
  border-color: var(--accent-soft);
}

.item-check[data-checked='true'] {
  background: var(--read);
  border-color: var(--read);
  color: var(--paper-raised);
}

.item-main {
  min-width: 0;
  flex: 1;
}

.item-label {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ink);
}

.item[data-checked='true'] .item-label {
  text-decoration: line-through;
  text-decoration-color: var(--ink-ghost);
}

.item-year {
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--ink-ghost);
  margin-left: 4px;
}

.item-detail {
  margin: 2px 0 0;
  font-size: 11px;
  line-height: 1.55;
  color: var(--ink-faint);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.item-url {
  display: inline-block;
  margin-top: 3px;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--accent);
  text-decoration: none;
}

.item-url:hover {
  text-decoration: underline;
}

.panel-empty {
  padding: 20px 14px;
  text-align: center;
}
</style>
