<script setup lang="ts">
import { computed } from 'vue'
import { docId, document as loadedDoc } from '../state/useDocument'
import {
  judgeElapsed,
  judgeError,
  judgeMode,
  judgeStatus,
  judgeTurns,
  requestJudgment,
  setJudgeMode,
} from '../state/useJudge'

/**
 * The judge switch — and the demo's second argument.
 *
 * The first argument is the sample switcher: two documents, two readers. This
 * one is sharper because it holds the document still. Flip it on the design
 * sample and the settings panel stops claiming the document has no defined
 * vocabulary and starts naming four terms, because a rule that could only ever
 * match Latin words has been replaced by something that can read.
 *
 * It is also the consent gate, which is why it is a labelled control and not a
 * quiet auto-upgrade: for a bundled sample nothing is at stake, but a visitor's
 * own document is theirs, and "the reader got smarter" is not a good enough
 * reason to have sent it somewhere without being asked.
 */

const emit = defineEmits<{ (e: 'explain'): void }>()

const isBuiltin = computed(() => loadedDoc.value?.source === 'builtin')

const label = computed(() => {
  if (judgeMode.value !== 'judge') return '判官'
  switch (judgeStatus.value) {
    case 'running':
      return '判定中'
    case 'failed':
      return '判官不可用'
    case 'done':
      return `判官 ${judgeTurns.value} 步 · ${(judgeElapsed.value / 1000).toFixed(0)}s`
    default:
      return '判官'
  }
})

const title = computed(() => {
  if (judgeMode.value === 'judge') {
    if (judgeStatus.value !== 'failed') return '由模型决定开哪些能力。再次点击退回规则判定'
    // Named rather than shown raw: a reader seeing "timeout" should know it is
    // this document being long, not the switch being broken
    const why =
      judgeError.value === 'timeout'
        ? '这份文档太长，判官没能在时限内读完'
        : judgeError.value === 'no-key'
          ? '这个部署没有配 key，判官不可用'
          : judgeError.value === 'too-large'
            ? '这份文档超出了判官能处理的长度'
            : `调用失败（${judgeError.value}）`
    return `${why}。已退回规则判定`
  }
  return isBuiltin.value
    ? '改由模型决定这份文档开哪些能力。内置样例是公开的'
    : '改由模型决定这份文档开哪些能力。会把当前文档发送到服务端判定'
})

async function toggle() {
  if (judgeMode.value === 'judge') {
    setJudgeMode('rules')
    return
  }
  // For an uploaded document the switch is the consent, so it has to be
  // possible to read what it means before it is flipped — hence the confirm.
  if (!isBuiltin.value) {
    const ok = window.confirm(
      '判官模式会把当前文档的全文发送到服务端，由模型决定开哪些阅读能力。\n\n' +
        '内置样例是公开的；这份文档是你自己的。确定要发送吗？',
    )
    if (!ok) return
  }
  setJudgeMode('judge')
  const doc = loadedDoc.value
  if (doc) await requestJudgment(docId.value, doc.raw, doc.name)
}
</script>

<template>
  <div class="judge">
    <button
      class="judge-toggle"
      :data-active="judgeMode === 'judge'"
      :data-status="judgeStatus"
      :title="title"
      @click="toggle"
    >
      <span class="dot" />
      {{ label }}
    </button>
    <button class="judge-why" title="这个开关是什么" @click="emit('explain')">?</button>
  </div>
</template>

<style scoped>
.judge {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
}

.judge-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 25px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--rule);
  background: var(--paper-raised);
  color: var(--ink-faint);
  font-size: 12px;
  white-space: nowrap;
  transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.judge-toggle:hover {
  border-color: var(--rule-strong);
  color: var(--ink);
}

.judge-toggle[data-active='true'] {
  background: var(--accent-wash);
  border-color: var(--accent-soft);
  color: var(--accent);
}

.judge-toggle[data-status='failed'][data-active='true'] {
  background: transparent;
  border-color: var(--rule-strong);
  color: var(--ink-faint);
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  border: 1px solid currentColor;
}

.judge-toggle[data-active='true'] .dot {
  background: currentColor;
}

/* Running is the one state worth animating: it is the only one the reader waits on */
.judge-toggle[data-status='running'][data-active='true'] .dot {
  animation: judge-pulse 1s ease-in-out infinite;
}

@keyframes judge-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.25;
  }
}

.judge-why {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  font-size: 11px;
  color: var(--ink-ghost);
}

.judge-why:hover {
  color: var(--accent);
}

@media (max-width: 1080px) {
  .judge-why {
    display: none;
  }
}
</style>
