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

/** Leading label on a heading: `5.5 ` / `12. ` / `b. ` / CJK numerals */
const LABEL_RE = /^\s*(?:\d+(?:\.\d+)*|[a-zA-Z]|[一二三四五六七八九十]+)\s*[.、．)）]?\s+/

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
