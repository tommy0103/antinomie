<script setup lang="ts">
import { helpOpen } from '../state/useUi'

const groups = [
  {
    title: 'Navigation',
    rows: [
      { keys: ['j'], label: 'Next section' },
      { keys: ['k'], label: 'Previous section' },
      { keys: ['g'], label: 'Jump to start' },
      { keys: ['G'], label: 'Jump to end' },
      { keys: ['1', '…', '9'], label: 'Jump to section N' },
      { keys: ['n'], label: 'Jump to the next unread section' },
    ],
  },
  {
    title: 'Reading',
    rows: [
      { keys: ['space'], label: 'Expand / collapse current section' },
      { keys: ['x'], label: 'Mark read' },
      { keys: ['s'], label: 'Mark skipped' },
      { keys: ['e'], label: 'Expand all' },
      { keys: ['c'], label: 'Collapse all' },
    ],
  },
  {
    title: 'Focus mode',
    rows: [
      { keys: ['↵'], label: 'Enter: one section at a time' },
      { keys: ['j', 'k'], label: 'Next / previous section' },
      { keys: ['x'], label: 'Done — advance to the next section' },
      { keys: ['s'], label: 'Skip — advance to the next section' },
      { keys: ['esc'], label: 'Back to the outline' },
    ],
  },
  {
    title: 'Interface',
    rows: [
      { keys: ['o'], label: 'Outline rail' },
      { keys: ['l'], label: 'Item checklist' },
      { keys: ['/'], label: 'Search' },
      { keys: ['f'], label: 'Cycle to the next facet' },
      { keys: ['t'], label: 'Toggle theme' },
      { keys: ['?'], label: 'This help' },
      { keys: ['⌫'], label: 'Return after following a reference' },
      { keys: ['esc'], label: 'Collapse all inline expansions' },
      { keys: ['esc'], label: 'Close overlay / back to full text' },
    ],
  },
]
</script>

<template>
  <div v-if="helpOpen" class="overlay-backdrop" @click.self="helpOpen = false">
    <div class="help">
      <header class="help-head">
        <h2>Keyboard shortcuts</h2>
        <button class="icon-button" @click="helpOpen = false">
          <svg viewBox="0 0 16 16" width="14" height="14">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </button>
      </header>

      <div class="help-body">
        <section v-for="group in groups" :key="group.title" class="help-group">
          <h3>{{ group.title }}</h3>
          <div v-for="row in group.rows" :key="row.label" class="help-row">
            <span class="help-keys">
              <span v-for="key in row.keys" :key="key" class="kbd">{{ key }}</span>
            </span>
            <span class="help-label">{{ row.label }}</span>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.help {
  width: min(680px, 100%);
  background: var(--paper-raised);
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}

.help-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--rule);
}

.help-head h2 {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 16px;
  font-weight: 600;
}

.help-body {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 20px;
  padding: 16px;
}

.help-group h3 {
  margin: 0 0 8px;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--ink-ghost);
  font-weight: 600;
}

.help-row {
  display: flex;
  align-items: baseline;
  gap: 9px;
  padding: 3px 0;
}

.help-keys {
  flex: none;
  display: flex;
  gap: 3px;
  min-width: 74px;
}

.help-label {
  font-size: 12.5px;
  color: var(--ink-soft);
}
</style>
