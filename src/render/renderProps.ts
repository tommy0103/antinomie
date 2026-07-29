import { computed } from 'vue'
import { isDark } from '../state/usePrefs'

/**
 * markstream props shared by every render site.
 *
 * `codeRenderer: 'pre'` is a deliberate trade-off.
 *
 * markstream renders code blocks through Shiki / Monaco by default, but both
 * runtimes are **optional peer dependencies**. Without them a code block sits
 * forever in its "loading" fallback skeleton — and that skeleton happens to be
 * excluded from the rule that reserves space for the gutter
 * (`:not(.code-pre-fallback)`), so the line numbers paint straight over the code.
 *
 * Installing the runtime fixes the rendering but not the second problem: the
 * gutter allots `min-height: 1lh` per number, while a wrapped line of code can
 * occupy two, and the drift accumulates. Line numbers and wrapping are mutually
 * exclusive in this implementation.
 *
 * For a read-only reader both problems have the same answer: **no line numbers,
 * no heavy runtime**. Line numbers serve review ("let's talk about line 47"),
 * not reading; reading wants render-on-open, offline, nothing to await.
 *
 * The cost is no syntax highlighting. To get it, install `stream-markdown` and
 * change this to 'shiki' — nothing else needs to change.
 */
export const renderProps = computed(() => ({
  final: true,
  isDark: isDark.value,
  codeRenderer: 'pre' as const,
}))
