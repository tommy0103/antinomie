<script setup lang="ts">
import { helpOpen } from '../state/useUi'

const groups = [
  {
    title: '导航',
    rows: [
      { keys: ['j'], label: '下一节' },
      { keys: ['k'], label: '上一节' },
      { keys: ['g'], label: '回到开头' },
      { keys: ['G'], label: '跳到结尾' },
      { keys: ['1', '…', '9'], label: '跳到第 N 节' },
      { keys: ['n'], label: '跳到下一个未读的节' },
    ],
  },
  {
    title: '阅读',
    rows: [
      { keys: ['space'], label: '展开 / 折叠当前节' },
      { keys: ['x'], label: '标记已读' },
      { keys: ['s'], label: '标记跳过' },
      { keys: ['e'], label: '全部展开' },
      { keys: ['c'], label: '全部折叠' },
    ],
  },
  {
    title: '专注模式',
    rows: [
      { keys: ['↵'], label: '进入：一次只读一节' },
      { keys: ['j', 'k'], label: '下一节 / 上一节' },
      { keys: ['x'], label: '读完了，自动进入下一节' },
      { keys: ['s'], label: '跳过，自动进入下一节' },
      { keys: ['esc'], label: '回到大纲' },
    ],
  },
  {
    title: '界面',
    rows: [
      { keys: ['o'], label: '大纲栏' },
      { keys: ['l'], label: '条目清单' },
      { keys: ['/'], label: '搜索' },
      { keys: ['f'], label: '切换到下一个分面' },
      { keys: ['t'], label: '切换主题' },
      { keys: ['?'], label: '本帮助' },
      { keys: ['⌫'], label: '跟着引用跳转后，回到原处' },
      { keys: ['esc'], label: '收起所有就地展开的内容' },
      { keys: ['esc'], label: '关闭浮层 / 回到全文' },
    ],
  },
]
</script>

<template>
  <div v-if="helpOpen" class="overlay-backdrop" @click.self="helpOpen = false">
    <div class="help">
      <header class="help-head">
        <h2>快捷键</h2>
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
