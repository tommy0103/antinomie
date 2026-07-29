<script setup lang="ts">
import { BUILTIN_SAMPLES } from '../platform/fileAdapter'
import { activeBuiltin, openBuiltin } from '../state/useDocument'

/**
 * Sample switcher.
 *
 * This is the demo's entire argument, and it needs no explanatory text: switch
 * between the two documents and the interface visibly changes — chips appear and
 * vanish, marks appear and vanish, references become clickable. Saying "it
 * assembles a different reader per document shape" convinces nobody; watching
 * the chrome rearrange does.
 *
 * The upload entry sits in the same row rather than hidden behind the filename,
 * because "try it on your own document" is the second thing a visitor should be
 * able to do, and nobody guesses that a filename is a file picker.
 */

const emit = defineEmits<{ (e: 'open-file'): void }>()
</script>

<template>
  <div class="samples">
    <span class="samples-label meta">样例</span>

    <button
      v-for="s in BUILTIN_SAMPLES"
      :key="s.id"
      class="sample"
      :data-active="activeBuiltin === s.id"
      :title="s.note"
      @click="openBuiltin(s.id)"
    >
      {{ s.label }}
    </button>

    <span class="samples-sep" />

    <button class="sample sample--upload" title="也可以拖一份 .md 进来" @click="emit('open-file')">
      打开你自己的 .md
    </button>
  </div>
</template>

<style scoped>
.samples {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.samples-label {
  letter-spacing: 0.08em;
}

.sample {
  height: 25px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--rule);
  background: var(--paper-raised);
  color: var(--ink-soft);
  font-size: 12px;
  white-space: nowrap;
  transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.sample:hover {
  border-color: var(--rule-strong);
  color: var(--ink);
}

.sample[data-active='true'] {
  background: var(--accent-wash);
  border-color: var(--accent-soft);
  color: var(--accent);
}

.samples-sep {
  width: 1px;
  height: 14px;
  background: var(--rule);
  margin: 0 2px;
}

/* Dashed, to read as "bring your own" rather than as a third sample */
.sample--upload {
  border-style: dashed;
  color: var(--ink-faint);
}

@media (max-width: 1080px) {
  .samples-label,
  .sample--upload {
    display: none;
  }
}
</style>
