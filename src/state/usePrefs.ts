import { computed, reactive, ref, watch } from 'vue'

/**
 * 全局偏好。跨文档共享，因此与阅读状态分开存储。
 */

export type ThemeMode = 'paper' | 'dark' | 'auto'
export type Measure = 'compact' | 'normal' | 'wide'
/**
 * 打开文档时的默认展开粒度。
 *
 * 'auto' 是默认值：由文档自己的形状决定（见 core/shape.ts）。参考型文档全部
 * 折叠，论证型文档全部展开。其余三个值是显式覆盖。
 */
export type FoldMode = 'auto' | 'all' | 'sections' | 'none'

export interface Prefs {
  theme: ThemeMode
  measure: Measure
  /** 正文字号缩放，1 = 基准 */
  fontScale: number
  foldMode: FoldMode
  outlineVisible: boolean
  panelVisible: boolean
  /** 中英文之间自动补空格 */
  autospace: boolean
  /**
   * 代码块折行。
   *
   * 默认关。散文该折行，代码不该——代码的缩进是有语义的，折行之后续行会顶到
   * 第 0 列，看起来像一条新语句。而代码块自己带 `overflow-x: auto`，横向滚动被
   * 关在块内部，不会牵动整页，代价远小于毁掉缩进。GitHub 与 VS Code 同样默认不折。
   */
  codeWrap: boolean
  /** 已读的节自动折叠 */
  autoCollapseRead: boolean
  /**
   * 保留段落内的软换行。
   *
   * CommonMark 规定段落里的单个换行应合并为空格，markstream 面向 chat 场景
   * 默认保留它。对文档来说保留通常是错的——样例文档的引言就有一行以逗号收尾，
   * 保留会把句子从中间断开。但确有人用「一句一行」的语义换行写法，故留作开关。
   */
  preserveLineBreaks: boolean
}

const STORAGE_KEY = 'antinomie:prefs:v1'

const defaults: Prefs = {
  theme: 'paper',
  measure: 'normal',
  fontScale: 1,
  foldMode: 'auto',
  outlineVisible: true,
  panelVisible: false,
  autospace: true,
  codeWrap: false,
  autoCollapseRead: true,
  preserveLineBreaks: false,
}

function load(): Prefs {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) return { ...defaults }
    return { ...defaults, ...(JSON.parse(stored) as Partial<Prefs>) }
  } catch {
    return { ...defaults }
  }
}

export const prefs = reactive<Prefs>(load())

watch(
  () => ({ ...prefs }),
  (value) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } catch {
      /* 隐私模式下写入会抛，忽略即可 */
    }
  },
  { deep: true },
)

export function resetPrefs(): void {
  Object.assign(prefs, defaults)
}

/**
 * 解析后的深浅色。除了驱动我们自己的 CSS 变量，还要传给 markstream 的 `isDark`——
 * 代码块高亮与 Mermaid 的配色由它自己管，光靠 CSS 变量改不动。
 */
const systemDark = ref(
  typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches,
)

if (typeof window !== 'undefined') {
  window
    .matchMedia('(prefers-color-scheme: dark)')
    .addEventListener('change', (e) => (systemDark.value = e.matches))
}

export const isDark = computed(() =>
  prefs.theme === 'auto' ? systemDark.value : prefs.theme === 'dark',
)

/** 正文行宽。中文按字计，西文按 ch 计，两者取同一个视觉宽度。 */
export const MEASURE_CH: Record<Measure, number> = {
  compact: 32,
  normal: 38,
  wide: 46,
}
