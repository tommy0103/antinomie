import type { DocumentStructure, Section } from './types'

/**
 * Glossary: words the document defines itself, then uses repeatedly dozens of
 * sections later.
 *
 * An inherent difficulty of design documents: they establish a vocabulary
 * (props / registry / override / fact graph / depends_on) and then argue in it.
 * When "override" turns up in section 10 you have to remember it was defined in
 * §5.6 — and if you do not, the only recourse is flipping back, which costs you
 * your position.
 *
 * This is **the same need as cross-references, with a different trigger**:
 *   - `§5.6` is explicit; the author is pointing
 *   - `override` is implicit; the author assumes you still remember
 *
 * The implicit kind is harder, because you are not even sure the word was ever
 * defined.
 *
 * The key observation: **the definition site is written into the heading**
 * (`5.6 override — a new case is an addition`). So terms and §N resolve to the
 * same thing — a Section — and can share one hover preview and one return stack.
 *
 * But "the heading contains this word" is far too loose: *usages* in sub-items
 * get taken for *definitions*. Measured against the sample design doc, 7 of 12
 * were wrong, e.g.
 *
 *     step  → "11.2 The extractor is the same for every step"  ← usage, not definition
 *     diff  → "b. Review rule changes by output, not YAML diff"  ← ditto
 *
 * What actually distinguishes a definition site is **the shape of the heading**:
 * `registry — each one is small`, `props: four categories`, `ESCAPE: emit but
 * lock` — the term comes first, followed by a separator, or is the entire
 * heading. That is the common form of a definitional heading.
 *
 * Deliberately narrow, for the same reason as cross-references: a term pointing
 * at the wrong place is much worse than a word that is not clickable. The cost
 * is missing definitions where the term is not leading, such as "6.1 The one new
 * mechanism: the fact graph" — an acceptable trade.
 */

export interface GlossaryTerm {
  term: string
  /** The section that defines it: the one whose heading leads with the term */
  section: Section
  /** Occurrences across the document, excluding the defining heading itself */
  count: number
}

/** Very short identifiers (id, fn, on) carry too much false-positive risk */
const MIN_TERM_LENGTH = 4
/** Too few occurrences means it is local phrasing, not document-wide vocabulary */
const MIN_OCCURRENCES = 3

/**
 * Words that are everywhere in technical writing but almost never the vocabulary
 * a given document defines. Including them just litters the prose with underlines.
 */
const STOPWORDS = new Set([
  'case', 'test', 'code', 'data', 'true', 'false', 'null', 'this', 'that',
  'with', 'from', 'when', 'then', 'else', 'json', 'yaml', 'html', 'http',
  'https', 'markdown', 'agent', 'token', 'prompt', 'model',
])

const IDENTIFIER_RE = /[A-Za-z][A-Za-z0-9_]{2,}/g

/**
 * Leading label on a heading: `5.5 ` / `12. ` / `b. ` / `一、`
 *
 * The label may be followed by punctuation, whitespace, or both — Chinese
 * numbering usually writes `一、标题` with no space, so requiring whitespace
 * left the numeral attached and `一` became a term candidate 80 times over.
 */
const LABEL_RE = /^\s*(?:\d+(?:\.\d+)*|[a-zA-Z]|[一二三四五六七八九十]+)(?:\s*[.、．)）]\s*|\s+)/

/**
 * A definitional heading: the term leads, followed by a separator or nothing.
 *   `registry — each one is small` / `props: four categories` / `fixtures`
 * As opposed to:
 *   `The extractor is the same for every step` / `…not a YAML diff`
 */
function definesTerm(title: string, term: string): boolean {
  const rest = title.replace(LABEL_RE, '')
  if (!rest.toLowerCase().startsWith(term.toLowerCase())) return false
  const after = rest.slice(term.length)
  return after === '' || /^\s*(?:——|—|--|：|:|、|，|,|\()/.test(after)
}
const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})/
const FENCE_CLOSE_RE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/

/** Count occurrences in prose only: code inside fences is illustration, not usage */
function proseOf(structure: DocumentStructure): string {
  const out: string[] = []
  let fence: string | null = null
  for (const line of structure.lines) {
    if (fence !== null) {
      const close = line.match(FENCE_CLOSE_RE)
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length) fence = null
      continue
    }
    const open = line.match(FENCE_OPEN_RE)
    if (open) {
      fence = open[1]
      continue
    }
    out.push(line)
  }
  return out.join('\n')
}

function countWord(haystack: string, word: string): number {
  // No adjacent identifier characters, so `step` does not match `stepping`
  const re = new RegExp(`(?<![A-Za-z0-9_])${word}(?![A-Za-z0-9_])`, 'gi')
  return (haystack.match(re) ?? []).length
}

/**
 * Resolve terms the judge named, by checking them against the document.
 *
 * The judge is the only layer here allowed to be semantic, and this is what
 * keeps that from meaning "trusted". It names a word and the section it thinks
 * defines it; every claim is then verified against the source:
 *
 *   1. the naming section exists, and its heading actually contains the word
 *   2. the word occurs in prose at least MIN_OCCURRENCES times beyond that heading
 *
 * A claim that fails either check is dropped, not repaired. So a hallucinated
 * term cannot reach the UI — not because the judge was handed a multiple-choice
 * list, but because the claim is checkable. That distinction is the whole point:
 * pre-enumerating candidates would have meant segmenting Chinese with another
 * heuristic, which is the thing that failed in the first place. Here the judge
 * reads the heading tree and says `取值表`; we only have to confirm it is real.
 *
 * The resolved shape is identical to the rules path, so hover preview, inline
 * expansion and the return stack are unchanged and cannot tell the two apart.
 */
export interface TermClaim {
  term: string
  /** Index into structure.flat — the section the judge says defines it */
  section: number
}

/** Longer than this and the judge has named a phrase, not a term */
const MAX_TERM_LENGTH = 12

/** Chinese has no word boundaries, so plain substring counting is all there is */
function countSubstring(haystack: string, needle: string): number {
  if (!needle) return 0
  let n = 0
  let at = haystack.indexOf(needle)
  while (at !== -1) {
    n++
    at = haystack.indexOf(needle, at + needle.length)
  }
  return n
}

const HAS_LATIN_RE = /[A-Za-z]/

export function resolveTerms(
  structure: DocumentStructure,
  claims: TermClaim[],
): GlossaryTerm[] {
  const prose = proseOf(structure)
  const out = new Map<string, GlossaryTerm>()

  for (const claim of claims) {
    const term = typeof claim?.term === 'string' ? claim.term.trim() : ''
    if (!term || term.length > MAX_TERM_LENGTH) continue

    const key = term.toLowerCase()
    if (out.has(key)) continue

    const section = structure.flat[claim.section]
    if (!section) continue
    // The heading must really contain the term; otherwise the definition site
    // is asserted rather than shown, and the jump would land nowhere useful
    if (!section.title.toLowerCase().includes(key)) continue

    // Latin gets word boundaries for free; CJK has to use substring counting
    const count = HAS_LATIN_RE.test(term)
      ? countWord(prose, term) - countWord(section.title, term)
      : countSubstring(prose, term) - countSubstring(section.title, term)
    if (count < MIN_OCCURRENCES) continue

    out.set(key, { term, section, count })
  }

  return [...out.values()].sort((a, b) => b.count - a.count)
}

export function buildGlossary(structure: DocumentStructure): GlossaryTerm[] {
  const prose = proseOf(structure)
  const found = new Map<string, GlossaryTerm>()

  for (const section of structure.flat) {
    for (const m of section.title.matchAll(IDENTIFIER_RE)) {
      const term = m[0]
      const lower = term.toLowerCase()
      if (term.length < MIN_TERM_LENGTH || STOPWORDS.has(lower)) continue
      // When a word appears in several headings, the earliest definition wins
      if (found.has(lower)) continue
      // Definitional headings only: a heading that merely uses the word is not a definition
      if (!definesTerm(section.title, term)) continue

      // Subtract the defining heading's own occurrence; the rest is actual usage
      const count = countWord(prose, term) - countWord(section.title, term)
      if (count < MIN_OCCURRENCES) continue

      found.set(lower, { term, section, count })
    }
  }

  return [...found.values()].sort((a, b) => b.count - a.count)
}

/** For the decorator: lowercased word → term */
export function glossaryIndex(terms: GlossaryTerm[]): Map<string, GlossaryTerm> {
  return new Map(terms.map((t) => [t.term.toLowerCase(), t]))
}
