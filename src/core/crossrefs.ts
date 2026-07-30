import { hashString } from './ids'
import type { DocumentStructure, Section } from './types'

/**
 * Cross-reference graph.
 *
 * This is the biggest structural difference between a design document and a
 * reference list: a design document **constantly references itself**. In the
 * sample used to validate this, §4.1 is cited six times and §3 three times.
 *
 * On paper such references can only be held in memory or chased by flipping
 * back. Flipping back costs you your reading position — and "I keep having to
 * re-read" in this kind of document is very likely not wandering attention at
 * all, but references forcing the issue: you went back **deliberately**, and
 * then could not find your way home.
 *
 * So the goal here is not to restrict the field of view, it is to make leaving
 * the current position unnecessary: preview in place, jump with a return path,
 * and let a referenced section know who cites it.
 *
 * Falls out for free, and authors care about it: **dangling references**. A
 * pointer to a number that does not exist means the document was refactored and
 * this reference was missed — a defect only visible once the graph is built.
 *
 * ## Two notations
 *
 * Recognising `§N` alone is not enough. The second design doc tested against
 * used both:
 *
 *     §9 · §12            numeric, always prefixed with §
 *     G3 · see G5 · G7    alphanumeric labels, usually unprefixed
 *
 * The G series was half of its 21 references. The difference is not stylistic
 * preference but **ambiguity**: a bare "3" appears everywhere in prose, so
 * numeric references need `§` to mark themselves; whereas a label like `G3` is
 * already distinctive enough — as long as this document really does number its
 * subsections with a G series, a `G3` in the prose is unlikely to be anything else.
 *
 * Hence bare labels only participate when **this document actually uses that
 * letter prefix**. The prefix set is derived from the headings at runtime rather
 * than hard-coded, so A1/B2 and similar schemes work too.
 */

export interface CrossRef {
  id: string
  /** As written in the source, e.g. `§4.1` */
  raw: string
  /** Normalised target number, e.g. `4.1` */
  target: string
  line: number
  /** Which section the reference appears in */
  fromSectionId: string | null
  fromSectionTitle: string
  /** Resolved target section; unresolved means a dangling reference */
  toSectionId: string | null
  /** Context from the reference's line, for the preview card */
  context: string
}

export interface CrossRefGraph {
  refs: CrossRef[]
  /** sectionId → the refs pointing at it */
  backlinks: Map<string, CrossRef[]>
  /** References to numbers that do not exist */
  dangling: CrossRef[]
  /** number → section, so the UI can resolve click targets */
  byNumber: Map<string, Section>
  /**
   * The literal spellings accepted as references (`§4.1`, `G3`).
   *
   * The UI decorates exactly this set and does not re-derive the rules — when
   * both sides judged separately we ended up with "23 in the graph, 18 on the
   * page". There is one rule, and it lives here.
   */
  tokens: string[]
}

const REF_RE = /§\s*(\d+(?:\.\d+)*)/g
/**
 * Inside a fence, only accept references preceded by a cue word.
 *
 * A `§N` inside a code block is one of two things, and they must be separated:
 *   - `# historical fixtures (see §9)`   → this document's section: a real reference
 *   - `§3 please submit on arrival`      → a section of the **generated letter**: not one
 *
 * The second is far more dangerous: `§3` would resolve to this document's
 * "3. Two-layer architecture", and clicking it lands somewhere entirely wrong.
 * A reference that points at the wrong place is much worse than one that is not
 * clickable, so this rule is deliberately narrow: better to miss a few real
 * references than to manufacture a false one.
 *
 * The CJK literals below are document *content* being matched, not UI copy.
 */
const CUE_BEFORE_REF_RE =
  /(?:见|参见|详见|参考|see|cf\.|per|refer to)\s*[（(]?\s*$/i
/**
 * A `§N` inside inline code is quotation, not direction.
 *
 * One line in the sample reads `` `§4.1 / §4.2 split into two tables` `` — the
 * whole phrase is backticked because the author is **quoting a phrasing**, not
 * pointing anywhere. Counting it inflates the reference total and reports §4.2
 * as dangling when it was never a reference at all.
 *
 * The mask substitutes equal-length spaces so that match indices stay aligned.
 */
function maskInlineCode(line: string): string {
  return line.replace(/`[^`]*`/g, (m) => ' '.repeat(m.length))
}

const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})/
const FENCE_CLOSE_RE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/

/**
 * Extract the leading label from a heading.
 *   `5.3 Slot declarations — only say what they depend on` → `5.3`
 *   `G3 raw locator`                                        → `G3`
 * Returns null when there is none: this document does not number its sections,
 * so cross-references cannot be resolved anyway.
 */
export function sectionNumber(title: string): string | null {
  const m = title.match(/^\s*([A-Za-z]?\d+(?:\.\d+)*)[.、．]?(?:\s+|$)/)
  return m ? m[1] : null
}

/** Letter prefixes this document uses (`G3` → `G`). Bare labels are only treated
 * as references under one of these. */
function labelPrefixes(byNumber: Map<string, Section>): string[] {
  const set = new Set<string>()
  for (const key of byNumber.keys()) {
    const m = key.match(/^([A-Za-z])\d/)
    if (m) set.add(m[1])
  }
  return [...set]
}

function contextOf(line: string): string {
  return line
    .replace(/^[\s>*+-]*(?:\d+[.)])?\s*/, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]*)\*\*/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

export function buildCrossRefs(
  structure: DocumentStructure,
  /**
   * Notation reported by the agent, when one is running.
   *
   * Supplied, it replaces both the `§N` regex and the runtime letter-prefix
   * derivation below. Those exist because this file has to guess how a document
   * refers to itself, and the guess was wrong on the first document that used a
   * different scheme — half its references were invisible until the prefix hack
   * was added. Something that read the document does not have to guess.
   */
  notation?: RegExp | null,
): CrossRefGraph {
  // number → section. On duplicates, the first occurrence wins.
  const byNumber = new Map<string, Section>()
  for (const s of structure.flat) {
    const n = sectionNumber(s.title)
    if (n && !byNumber.has(n)) byNumber.set(n, s)
  }

  const prefixes = notation ? [] : labelPrefixes(byNumber)
  const bareLabelRe = prefixes.length
    ? new RegExp(`(?<![A-Za-z0-9_])([${prefixes.join('')}]\\d+(?:\\.\\d+)*)(?![A-Za-z0-9_])`, 'g')
    : null

  const refs: CrossRef[] = []
  let fence: string | null = null

  structure.lines.forEach((line, index) => {
    let inFence = false
    if (fence !== null) {
      const close = line.match(FENCE_CLOSE_RE)
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length) {
        fence = null
        return
      }
      inFence = true
    } else {
      const open = line.match(FENCE_OPEN_RE)
      if (open) {
        fence = open[1]
        return
      }
    }

    const scannable = inFence ? line : maskInlineCode(line)
    const refRe = notation ? new RegExp(notation.source, 'g') : REF_RE
    const explicit = [...scannable.matchAll(refRe)].filter(
      (m) => !inFence || CUE_BEFORE_REF_RE.test(line.slice(0, m.index)),
    )
    // Bare labels: only match prefixes this document actually uses; unknown ones never count
    const bare = bareLabelRe
      ? [...scannable.matchAll(bareLabelRe)].filter(
          (m) => !inFence || CUE_BEFORE_REF_RE.test(line.slice(0, m.index)),
        )
      : []
    const found = [...explicit, ...bare].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    if (!found.length) return

    // Owning section: flat is depth-first, so the last one containing this line is the deepest
    let from: Section | null = null
    for (const s of structure.flat) {
      if (index >= s.startLine && index < s.endLine) from = s
    }
    const context = contextOf(line)

    for (const m of found) {
      // The built-in patterns capture the number; an agent-reported notation is
      // a plain matcher with no groups, so the label has to be read back out of
      // the whole match. It must keep any letter prefix: `G3` addresses the
      // section titled `G3`, and reducing it to `3` made every reference in a
      // G-numbered document dangle.
      const target =
        m[1] ?? (m[0].replace(/^[§\s]+/, '').match(/^[A-Za-z]?\d+(?:\.\d+)*/)?.[0] ?? '')
      if (!target) continue
      const to = byNumber.get(target) ?? null
      refs.push({
        id: `r${hashString(`${target}:${index}:${m.index}`)}`,
        raw: m[0].replace(/\s+/, ''),
        target,
        line: index,
        fromSectionId: from?.id ?? null,
        fromSectionTitle: from?.title ?? '（引言）',
        toSectionId: to?.id ?? null,
        context,
      })
    }
  })

  const backlinks = new Map<string, CrossRef[]>()
  for (const ref of refs) {
    if (!ref.toSectionId) continue
    const list = backlinks.get(ref.toSectionId)
    if (list) list.push(ref)
    else backlinks.set(ref.toSectionId, [ref])
  }

  return {
    refs,
    backlinks,
    dangling: refs.filter((r) => !r.toSectionId),
    byNumber,
    tokens: [...new Set(refs.map((r) => r.raw))],
  }
}

/** Most-referenced sections — "where is this document's hub" */
export function hubs(graph: CrossRefGraph, limit = 5): Array<{ sectionId: string; count: number }> {
  return [...graph.backlinks.entries()]
    .map(([sectionId, list]) => ({ sectionId, count: list.length }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}
