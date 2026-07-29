<script setup lang="ts">
import { computed } from 'vue'
import { sectionNumber } from '../core/crossrefs'
import { formatReadingTime } from '../core/stats'
import {
  cancelHide,
  excerptOf,
  expandHere,
  gotoRef,
  gotoTerm,
  hidePreview,
  preview,
} from '../state/useReferences'

/**
 * Hover preview card for references.
 *
 * Its entire reason for existing: **when a glance is enough, do not jump.**
 * A jump costs your reading position, and following a §N in a design document
 * and failing to get back is the most tractable cause of "I keep having to
 * re-read".
 *
 * So the card carries the minimum needed to decide whether the jump is worth
 * making: title, opening sentences, length, and how many times the target is
 * referenced overall (heavily referenced means it is a hub, worth reading properly).
 */

const MARGIN = 10
const WIDTH = 380

function expand() {
  const p = preview.value
  if (!p) return
  // Expand after the block containing the reference that triggered this preview
  const anchor = document.elementFromPoint(
    p.anchor.left + p.anchor.width / 2,
    p.anchor.top + p.anchor.height / 2,
  ) as HTMLElement | null
  const el = anchor?.closest('.xref, .xterm') as HTMLElement | null
  if (el) expandHere(p.section, el)
}

function jump() {
  const p = preview.value
  if (!p) return
  // Terms and §N both land on the same thing (a Section) via the same return stack
  if (p.kind === 'term') gotoTerm(p.section.title.match(/[A-Za-z][A-Za-z0-9_]{2,}/)?.[0] ?? '')
  else gotoRef(sectionNumber(p.section.title) ?? '')
}

const position = computed(() => {
  const p = preview.value
  if (!p) return null
  const a = p.anchor
  // Below the reference by default; flips above when there is no room
  const below = a.bottom + MARGIN
  const flip = below + 200 > window.innerHeight && a.top > 220
  const left = Math.min(Math.max(MARGIN, a.left - 20), window.innerWidth - WIDTH - MARGIN)
  return {
    left: `${left}px`,
    ...(flip ? { bottom: `${window.innerHeight - a.top + MARGIN}px` } : { top: `${below}px` }),
  }
})
</script>

<template>
  <div
    v-if="preview && position"
    class="xref-card"
    :style="position"
    @mouseenter="cancelHide"
    @mouseleave="hidePreview"
  >
    <header class="xref-card-head">
      <span v-if="preview.kind === 'term'" class="xref-card-kind">defined in</span>
      <span class="xref-card-title">{{ preview.section.title }}</span>
      <span class="meta">{{ formatReadingTime(preview.section.stats.readingMinutes) }}</span>
    </header>

    <p class="xref-card-body">{{ excerptOf(preview.section) }}</p>

    <footer class="xref-card-foot">
      <span v-if="preview.kind === 'term'" class="meta">
        This term occurs {{ preview.usages }} times
      </span>
      <span v-else-if="preview.backlinks.length > 1" class="meta">
        {{ preview.backlinks.length }} references to this section
      </span>
      <span v-else class="meta">Referenced once</span>
      <span class="xref-card-actions">
        <!--
          "Expand here" comes first because it is the default action. Jumping
          risks your reading position (return stack notwithstanding); expanding
          in place does not.
        -->
        <button class="xref-card-go" @click="expand">Expand here</button>
        <button class="xref-card-go xref-card-go--weak" @click="jump">Go there →</button>
      </span>
    </footer>
  </div>
</template>

<style scoped>
.xref-card {
  position: fixed;
  z-index: 70;
  width: 380px;
  max-width: calc(100vw - 20px);
  padding: 12px 14px;
  background: var(--paper-raised);
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius);
  box-shadow: var(--shadow-md);
  animation: xref-in 0.12s ease;
}

@keyframes xref-in {
  from { opacity: 0; transform: translateY(-3px); }
  to { opacity: 1; transform: none; }
}

.xref-card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}

.xref-card-kind {
  font-size: 11px;
  color: var(--ink-faint);
  flex: none;
}

.xref-card-title {
  font-family: var(--font-serif);
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
}

.xref-card-body {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 13px;
  line-height: 1.72;
  color: var(--ink-soft);
}

.xref-card-foot {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--rule);
}

.xref-card-actions {
  display: flex;
  gap: 12px;
  flex: none;
}

.xref-card-go {
  font-size: 11.5px;
  color: var(--accent);
  white-space: nowrap;
}

.xref-card-go--weak {
  color: var(--ink-faint);
}

.xref-card-go--weak:hover {
  color: var(--accent);
}

.xref-card-go:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
