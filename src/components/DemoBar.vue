<script setup lang="ts">
import { BUILTIN_SAMPLES } from '../platform/fileAdapter'
import { activeBuiltin, openBuiltin } from '../state/useDocument'
import { judgeAvailable } from '../state/useJudge'
import JudgeSwitch from './JudgeSwitch.vue'

/**
 * The demo strip.
 *
 * Everything here argues *about* the reader rather than being part of it:
 * which sample you are looking at, and which thing decided how to read it.
 * They were in the top bar, where five controls you touch once each held
 * permanent space next to tools you use continuously — at a narrow window they
 * pushed the document name and the progress bar out entirely.
 *
 * A separate band is the honest arrangement rather than merely a tidier one.
 * The README opens with "a demo, not a product"; this is where the demo talks,
 * and the bar below it is the product's own chrome. Reading it as scaffolding
 * is correct, which is why it looks like scaffolding — flatter, smaller, on a
 * tinted ground, sitting outside the paper.
 */

const emit = defineEmits<{ (e: 'open-file'): void; (e: 'explain'): void }>()
</script>

<template>
  <div class="demobar">
    <span class="demobar-tag">demo</span>

    <div class="group">
      <button
        v-for="s in BUILTIN_SAMPLES"
        :key="s.id"
        class="pill"
        :data-active="activeBuiltin === s.id"
        :title="s.note"
        @click="openBuiltin(s.id)"
      >
        {{ s.label }}
      </button>
      <button class="pill pill--open" title="也可以拖一份 .md 进来" @click="emit('open-file')">
        打开你自己的 .md
      </button>
    </div>

    <template v-if="judgeAvailable">
      <span class="sep" />
      <JudgeSwitch @explain="emit('explain')" />
    </template>

    <!--
      One line, stated once. Switching samples shows that the reader rearranges
      per document; the judge switch shows the same document rearranging when
      something else decides. Neither is obvious from a chip, and a tooltip is
      not read by someone who does not already know there is something to read.
    -->
    <p class="demobar-note">
      {{ judgeAvailable ? '同一份文档，换个判定方式，界面会变' : '两份样例，两种阅读器' }}
    </p>
  </div>
</template>

<style scoped>
.demobar {
  display: flex;
  align-items: center;
  gap: 8px;
  height: var(--demobar-height);
  padding: 0 12px;
  /* Outside the paper: this band is not part of the document surface */
  background: var(--demo-ground);
  border-bottom: 1px solid var(--rule);
  font-size: 12px;
  overflow-x: auto;
  scrollbar-width: none;
}

.demobar::-webkit-scrollbar {
  display: none;
}

.demobar-tag {
  flex: none;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--ink-ghost);
  padding-right: 2px;
}

.group {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: none;
}

.pill {
  height: 21px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid transparent;
  color: var(--ink-faint);
  font-size: 12px;
  white-space: nowrap;
  transition: background 0.12s ease, color 0.12s ease, border-color 0.12s ease;
}

.pill:hover {
  color: var(--ink);
  background: var(--paper-raised);
}

.pill[data-active='true'] {
  background: var(--paper);
  border-color: var(--rule);
  color: var(--ink);
}

.pill--open {
  border-style: dashed;
  border-color: var(--rule);
  color: var(--ink-ghost);
}

.sep {
  width: 1px;
  height: 13px;
  background: var(--rule);
  flex: none;
}

.demobar-note {
  margin: 0 0 0 auto;
  padding-left: 16px;
  flex: none;
  font-size: 11px;
  color: var(--ink-ghost);
}

@media (max-width: 1080px) {
  .demobar-note {
    display: none;
  }
}

@media (max-width: 720px) {
  .demobar-tag {
    display: none;
  }
}
</style>
