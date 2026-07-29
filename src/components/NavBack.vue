<script setup lang="ts">
import { canGoBack, goBack, navStack } from '../state/useReferences'

/**
 * Back button.
 *
 * Appears only after following a reference. Deliberately a persistent floating
 * control rather than a hidden shortcut: "jumped away, could not get back" is
 * the main way reading position is lost in these documents, so the way back has
 * to be visible.
 *
 * The button names **where it returns to**, rather than showing a bare arrow —
 * knowing the destination beforehand means not having to click to find out.
 */
const top = () => navStack.value[navStack.value.length - 1]
</script>

<template>
  <button v-if="canGoBack()" class="nav-back" @click="goBack">
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
      <path d="M10 3.5L5.5 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8"
        stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    Back to
    <span class="nav-back-label">{{ top()?.label }}</span>
    <span class="kbd">⌫</span>
  </button>
</template>

<style scoped>
.nav-back {
  position: fixed;
  left: 50%;
  bottom: 26px;
  transform: translateX(-50%);
  z-index: 65;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 13px;
  border: 1px solid var(--rule-strong);
  border-radius: 999px;
  background: var(--paper-raised);
  box-shadow: var(--shadow-md);
  font-size: 12.5px;
  color: var(--ink-soft);
  animation: nav-back-in 0.16s ease;
}

@keyframes nav-back-in {
  from { opacity: 0; transform: translate(-50%, 6px); }
  to { opacity: 1; transform: translate(-50%, 0); }
}

.nav-back:hover {
  border-color: var(--accent-soft);
  color: var(--accent);
}

.nav-back-label {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-serif);
  font-weight: 600;
  color: var(--ink);
}

.nav-back:hover .nav-back-label {
  color: var(--accent);
}
</style>
