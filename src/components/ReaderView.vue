<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import MarkdownRender from 'markstream-vue'
import { docStructure } from '../state/useDocument'
import { notePosition } from '../state/useReadState'
import { renderProps } from '../render/renderProps'
import { visibleId } from '../state/useUi'
import SectionNode from './SectionNode.vue'

const scroller = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null

/**
 * Scroll following. An IntersectionObserver watches each top-level heading row;
 * the one nearest the top of the viewport is taken as the current position and
 * highlighted in the outline.
 */
function observeSections() {
  observer?.disconnect()
  const root = scroller.value
  if (!root) return

  observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      if (visible.length) {
        const id = visible[0].target.id.replace(/^section-/, '')
        visibleId.value = id
        // Also advance the furthest-reached marker: documents without manual
        // marks derive their progress from it
        notePosition(docStructure.value?.sections ?? [], id, root.scrollTop)
      }
    },
    { root, rootMargin: '-8% 0px -70% 0px', threshold: 0 },
  )

  for (const section of docStructure.value?.sections ?? []) {
    const el = document.getElementById(`section-${section.id}`)
    if (el) observer.observe(el)
  }
}

onMounted(observeSections)
onBeforeUnmount(() => observer?.disconnect())
watch(
  () => docStructure.value?.sections,
  () => requestAnimationFrame(observeSections),
)

defineExpose({ scroller })
</script>

<template>
  <div ref="scroller" class="reader">
    <article v-if="docStructure" class="reader-inner">
      <header class="doc-head">
        <h1 v-if="docStructure.title" class="doc-title">{{ docStructure.title }}</h1>
        <div v-if="docStructure.lead" v-autospace v-refs v-code-copy class="prose doc-lead">
          <MarkdownRender :content="docStructure.lead" v-bind="renderProps" />
        </div>
      </header>

      <div class="sections">
        <SectionNode
          v-for="section in docStructure.sections"
          :key="section.id"
          :section="section"
          is-top
        />
      </div>

      <footer class="doc-foot meta">
        End of document · {{ docStructure.sections.length }} sections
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

.doc-head {
  margin-bottom: 26px;
}

.doc-title {
  font-family: var(--font-serif);
  font-size: 27px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--ink);
  margin: 0 0 14px;
  padding-left: 10px;
  text-wrap: pretty;
  letter-spacing: 0.01em;
}

.doc-lead {
  padding-left: 10px;
  /* The preamble sits one step below body text. markstream's token has to be set
     too, since it re-declares font-size on its own nodes and inheritance cannot reach it. */
  --ms-text-body: calc(var(--size-body) * 0.94);
  font-size: calc(var(--size-body) * 0.94);
  color: var(--ink-soft);
}

.sections {
  border-top: 1px solid var(--rule);
}

.doc-foot {
  margin-top: 22px;
  padding-left: 10px;
  color: var(--ink-ghost);
}
</style>
