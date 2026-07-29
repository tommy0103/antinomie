import type { SectionStats } from './types'

/**
 * Per-section size stats. These let a collapsed row answer "is this section
 * worth expanding?" — the precondition for outline-as-document: a collapsed
 * row has to carry enough information to decide on.
 */

const CJK_RE = /[㐀-䶿一-鿿豈-﫿぀-ヿ가-힯]/gu
const LATIN_WORD_RE = /[A-Za-z0-9][A-Za-z0-9'’\-_.]*/g

/** CJK reading speed (chars/min). Conservative, for technical prose. */
const CJK_PER_MIN = 340
/** Latin reading speed (words/min) */
const LATIN_PER_MIN = 200
/** Code is budgeted for comprehension rather than skimming (seconds/line) */
const CODE_SECONDS_PER_LINE = 1.4

export function emptyStats(): SectionStats {
  return {
    cjkChars: 0,
    latinWords: 0,
    readingMinutes: 0,
    links: 0,
    codeBlocks: 0,
    tables: 0,
    images: 0,
    listItems: 0,
  }
}

/** Split out fenced code: prose counts exclude it, but it gets its own time budget */
function splitFences(markdown: string): { prose: string; codeLines: number; codeBlocks: number } {
  const lines = markdown.split('\n')
  const prose: string[] = []
  let codeLines = 0
  let codeBlocks = 0
  let fence: string | null = null

  for (const line of lines) {
    const open = line.match(/^\s{0,3}(`{3,}|~{3,})/)
    if (fence === null) {
      if (open) {
        fence = open[1][0].repeat(open[1].length)
        codeBlocks++
        continue
      }
      prose.push(line)
    } else {
      const close = line.match(/^\s{0,3}(`{3,}|~{3,})\s*$/)
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length) {
        fence = null
        continue
      }
      codeLines++
    }
  }
  return { prose: prose.join('\n'), codeLines, codeBlocks }
}

export function computeStats(markdown: string): SectionStats {
  const { prose, codeLines, codeBlocks } = splitFences(markdown)

  // Inline code does not count as reading, but keep a placeholder so that
  // `max_retries` is not split into two Latin words
  const counted = prose.replace(/`[^`\n]*`/g, ' ')

  const cjkChars = (counted.match(CJK_RE) ?? []).length
  const latinWords = (counted.match(LATIN_WORD_RE) ?? []).length

  const links =
    (prose.match(/\[[^\]\n]*\]\([^)\s]+/g) ?? []).length +
    (prose.match(/<https?:\/\/[^>\s]+>/g) ?? []).length
  const images = (prose.match(/!\[[^\]\n]*\]\(/g) ?? []).length
  const tables = (prose.match(/^\s*\|[^\n]*\|\s*$\n\s*\|[\s:|-]+\|\s*$/gm) ?? []).length
  const listItems = (prose.match(/^\s*(?:[-*+]|\d+[.)])\s+/gm) ?? []).length

  const readingMinutes =
    cjkChars / CJK_PER_MIN + latinWords / LATIN_PER_MIN + (codeLines * CODE_SECONDS_PER_LINE) / 60

  return {
    cjkChars,
    latinWords,
    readingMinutes,
    links: links - images >= 0 ? links - images : links,
    codeBlocks,
    tables,
    images,
    listItems,
  }
}

export function addStats(a: SectionStats, b: SectionStats): SectionStats {
  return {
    cjkChars: a.cjkChars + b.cjkChars,
    latinWords: a.latinWords + b.latinWords,
    readingMinutes: a.readingMinutes + b.readingMinutes,
    links: a.links + b.links,
    codeBlocks: a.codeBlocks + b.codeBlocks,
    tables: a.tables + b.tables,
    images: a.images + b.images,
    listItems: a.listItems + b.listItems,
  }
}

/** Reading-time label shown on a collapsed row */
export function formatReadingTime(minutes: number): string {
  if (minutes < 0.75) return '< 1 min'
  if (minutes < 60) return `${Math.round(minutes)} min`
  const h = minutes / 60
  return `${h < 10 ? h.toFixed(1) : Math.round(h)} h`
}

/** Volume label shown on a collapsed row */
export function formatVolume(stats: SectionStats): string {
  const total = stats.cjkChars + stats.latinWords
  if (total < 1000) return `${total} chars`
  return `${(total / 1000).toFixed(1)}k chars`
}
