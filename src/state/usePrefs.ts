import { computed, reactive, ref, watch } from 'vue'

/**
 * Global preferences. Shared across documents, hence stored separately from
 * per-document reading state.
 */

export type ThemeMode = 'paper' | 'dark' | 'auto'
export type Measure = 'compact' | 'normal' | 'wide'
/**
 * Fold granularity applied when a document is opened.
 *
 * 'auto' is the default: decided by the document's own shape (see core/shape.ts).
 * Reference documents collapse fully, prose documents expand fully. The other
 * three values are explicit overrides.
 */
export type FoldMode = 'auto' | 'all' | 'sections' | 'none'

export interface Prefs {
  theme: ThemeMode
  measure: Measure
  /** Body text scale, 1 = baseline */
  fontScale: number
  foldMode: FoldMode
  outlineVisible: boolean
  panelVisible: boolean
  /** Insert spacing between CJK and Latin runs */
  autospace: boolean
  /**
   * Wrap long lines in code blocks.
   *
   * Off by default. Prose should wrap; code should not — indentation in code is
   * semantic, and a wrapped continuation starts at column 0, where it reads like
   * a new statement. Code blocks carry their own `overflow-x: auto`, so the
   * horizontal scroll stays inside the block rather than moving the page: a much
   * smaller cost than destroying indentation. GitHub and VS Code also default to
   * no wrapping.
   */
  codeWrap: boolean
  /** Collapse a section once it is marked read */
  autoCollapseRead: boolean
  /**
   * Preserve soft line breaks inside a paragraph.
   *
   * CommonMark folds a single newline inside a paragraph into a space;
   * markstream preserves it, which is right for chat. For documents it is
   * usually wrong — the sample's preamble has a line ending in a comma, and
   * preserving it breaks the sentence mid-flow. But semantic line breaks
   * (one sentence per line) are a real style, hence the switch.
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
      /* Private mode throws on write; ignoring is fine */
    }
  },
  { deep: true },
)

export function resetPrefs(): void {
  Object.assign(prefs, defaults)
}

/**
 * Resolved light/dark. Besides driving our own CSS variables this is passed to
 * markstream's `isDark` — it manages code highlighting and Mermaid colours
 * itself, which CSS variables alone cannot reach.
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

/** Measure. Counted in characters for CJK and in ch for Latin, tuned to the
 * same visual width. */
export const MEASURE_CH: Record<Measure, number> = {
  compact: 32,
  normal: 38,
  wide: 46,
}
