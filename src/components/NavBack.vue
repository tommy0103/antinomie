<script setup lang="ts">
import { canGoBack, goBack, navStack } from '../state/useReferences'

/**
 * 返回按钮。
 *
 * 只在跟着引用跳转过之后出现。刻意做成一个常驻的浮标而不是藏进快捷键：
 * 「跳过去然后回不来」是这类文档丢失阅读位置的主要途径，回来的路必须是可见的。
 *
 * 按钮上写明**回到哪**，而不是一个孤零零的箭头——回去之前就知道会去哪，
 * 才不用先点一下试试。
 */
const top = () => navStack.value[navStack.value.length - 1]
</script>

<template>
  <button v-if="canGoBack()" class="nav-back" @click="goBack">
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
      <path d="M10 3.5L5.5 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8"
        stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    回到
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
