<script setup lang="ts">
import { computed } from 'vue'
import MarkdownRender from 'markstream-vue'
import { sectionsMissingFacet, sliceByFacet } from '../core/facets'
import { can, docStructure, facets } from '../state/useDocument'
import { cycleStatus, statusOf } from '../state/useReadState'
import { renderProps } from '../render/renderProps'
import { activeFacet, cursorId, scrollToSection } from '../state/useUi'

const facet = computed(() => facets.value.find((f) => f.key === activeFacet.value) ?? null)
const slices = computed(() =>
  docStructure.value && activeFacet.value ? sliceByFacet(docStructure.value, activeFacet.value) : [],
)
const missing = computed(() =>
  docStructure.value && activeFacet.value ? sectionsMissingFacet(docStructure.value, activeFacet.value) : [],
)

function backToSection(id: string) {
  activeFacet.value = null
  cursorId.value = id
  requestAnimationFrame(() => scrollToSection(id, 'auto'))
}
</script>

<template>
  <div class="reader">
    <article v-if="facet" class="reader-inner">
      <header class="facet-head">
        <h1 class="facet-title">{{ facet.label }}</h1>
        <p class="facet-sub meta">
          The whole document projected along this field · covering {{ facet.count }}/{{ docStructure?.sections.length ?? 0 }} sections
        </p>
      </header>

      <div class="slices">
        <section v-for="slice in slices" :key="slice.child.id" class="slice"
          :data-status="statusOf(slice.section.id)">
          <header class="slice-head">
            <button v-if="can('sectionMarks')" class="slice-status" :data-status="statusOf(slice.section.id)"
              title="Mark this section" @click="cycleStatus(slice.section.id)">
              <svg v-if="statusOf(slice.section.id) === 'read'" viewBox="0 0 16 16" width="10" height="10">
                <path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" stroke-width="2.2"
                  stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <svg v-else-if="statusOf(slice.section.id) === 'skipped'" viewBox="0 0 16 16" width="10" height="10">
                <path d="M3.5 8h9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
              </svg>
            </button>

            <button class="slice-title" @click="backToSection(slice.section.id)">
              {{ slice.section.title }}
              <span v-if="slice.section.marks.stars" class="slice-stars">
                {{ '★'.repeat(slice.section.marks.stars) }}
              </span>
            </button>
          </header>

          <div v-autospace v-refs v-code-copy class="prose slice-body">
            <MarkdownRender :content="slice.child.content" v-bind="renderProps" />
          </div>
        </section>
      </div>

      <!--
        Sections lacking this field have to be named. The most dangerous failure
        mode of a facet view is leaving the impression you have seen everything
        when several sections simply do not have this column.
      -->
      <footer v-if="missing.length" class="facet-missing">
        <p class="meta">{{ missing.length }} sections have no "{{ facet.label }}" and are not shown above:</p>
        <div class="missing-list">
          <button v-for="section in missing" :key="section.id" class="chip chip--mini"
            @click="backToSection(section.id)">
            {{ section.title }}
          </button>
        </div>
      </footer>
    </article>
  </div>
</template>

<style scoped>
.reader {
  overflow-y: auto;
  overscroll-behavior-y: contain;
  height: 100%;
  padding: 26px 28px 40vh;
}

.reader-inner {
  max-width: 860px;
  margin: 0 auto;
}

.facet-head {
  padding-left: 10px;
  margin-bottom: 22px;
}

.facet-title {
  font-family: var(--font-serif);
  font-size: 25px;
  font-weight: 600;
  margin: 0 0 5px;
  color: var(--ink);
}

.facet-sub {
  margin: 0;
}

.slices {
  border-top: 1px solid var(--rule);
}

.slice {
  border-bottom: 1px solid var(--rule);
  padding: 16px 10px 6px;
}

.slice[data-status='read'],
.slice[data-status='skipped'] {
  opacity: 0.55;
}

.slice-head {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 8px;
}

.slice-status {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1.5px solid var(--rule-strong);
  color: transparent;
}

.slice-status[data-status='read'] {
  background: var(--read);
  border-color: var(--read);
  color: var(--paper-raised);
}

.slice-status[data-status='skipped'] {
  background: var(--skipped-wash);
  border-color: var(--skipped);
  color: var(--skipped);
}

.slice-title {
  font-family: var(--font-serif);
  font-size: 15px;
  font-weight: 600;
  color: var(--ink-soft);
  text-align: left;
}

.slice-title:hover {
  color: var(--accent);
}

.slice-stars {
  font-size: 10px;
  color: var(--star);
  margin-left: 5px;
}

.slice-body {
  padding-left: 25px;
}

.facet-missing {
  margin-top: 24px;
  padding: 14px 10px;
  border: 1px dashed var(--rule-strong);
  border-radius: var(--radius);
}

.facet-missing p {
  margin: 0 0 9px;
}

.missing-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip--mini {
  height: 22px;
  font-size: 11.5px;
  padding: 0 9px;
}
</style>
