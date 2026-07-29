import { computed } from 'vue'
import { isDark } from '../state/usePrefs'

/**
 * 三个渲染点共用的 markstream 参数。
 *
 * `codeRenderer: 'pre'` 是一个明确的取舍：
 *
 * markstream 默认走 Shiki / Monaco 渲染代码块，但那两个运行时是**可选 peer 依赖**。
 * 没装的时候，代码块会永久停在「加载中」的降级骨架里——而降级骨架恰好被排除在
 * 「给代码留出行号栏空间」那条规则之外（`:not(.code-pre-fallback)`），于是行号
 * 直接压在代码上。
 *
 * 装上运行时能解决渲染，但解决不了第二个问题：行号栏用 `min-height: 1lh` 一行一个，
 * 而开着折行时一行代码可能占两行，往下会累积错位。行号与折行在这个实现里互斥。
 *
 * 对一个只读阅读器来说，两个问题的答案是同一个：**不要行号，也不要重运行时**。
 * 行号服务的是「我们讨论一下第 47 行」这种审阅动作，不是阅读；而阅读要的是打开
 * 即渲染、离线可用、不等异步。
 *
 * 代价是没有语法高亮。想要的话装上 `stream-markdown` 再把这里改成 'shiki' 即可，
 * 其余代码一行都不用动。
 */
export const renderProps = computed(() => ({
  final: true,
  isDark: isDark.value,
  codeRenderer: 'pre' as const,
}))
