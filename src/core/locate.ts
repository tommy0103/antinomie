import type { Facet } from './facets'
import type { GlossaryTerm } from './glossary'
import type { TermFinding, Verdict } from './agent'
import type { DocumentStructure, Section } from './types'

/**
 * Locating what the agent named.
 *
 * This is the downstream half of the inversion. The agent judged and named;
 * this file finds where those names are so they can be rendered. It decides
 * nothing — in particular there is no occurrence threshold here. An earlier
 * version dropped a term the agent had accepted unless it recurred at least
 * three times, which is a rule overruling the judgment it was supposed to be
 * replacing. What is left is the one question that is a fact rather than an
 * opinion: **is this string in the document, and where.**
 *
 * A name that cannot be located is dropped, because there is nothing to point
 * at — a rendering constraint, not a disagreement.
 */

function normalise(s: string): string {
  // Headings are quoted back by the agent, so tolerate whitespace drift only
  return s.replace(/\s+/g, ' ').trim().toLowerCase()
}

/** Match a quoted heading to the section it names */
function findSection(structure: DocumentStructure, heading: string): Section | null {
  const want = normalise(heading)
  if (!want) return null

  let exact: Section | null = null
  let contained: Section | null = null
  for (const s of structure.flat) {
    const title = normalise(s.title)
    const raw = normalise(s.rawTitle)
    if (title === want || raw === want) {
      exact = s
      break
    }
    // The agent may quote the heading with its number when the parsed title
    // dropped it, or the other way round
    if (!contained && (title.includes(want) || want.includes(title)) && title.length > 1) {
      contained = s
    }
  }
  return exact ?? contained
}

const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})/
const FENCE_CLOSE_RE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/

/** Prose only: an occurrence inside a fence is illustration, not usage */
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

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0
  let n = 0
  let at = haystack.indexOf(needle)
  while (at !== -1) {
    n++
    at = haystack.indexOf(needle, at + needle.length)
  }
  return n
}

/**
 * Resolve the agent's terms to sections.
 *
 * Kept: the term must occur in the document, and its defining heading must be
 * findable. Dropped: any judgment about whether it occurs *often enough*.
 */
export function locateTerms(
  structure: DocumentStructure,
  findings: TermFinding[],
): GlossaryTerm[] {
  const prose = proseOf(structure)
  const out = new Map<string, GlossaryTerm>()

  for (const f of findings) {
    const term = typeof f?.term === 'string' ? f.term.trim() : ''
    if (!term) continue
    const key = term.toLowerCase()
    if (out.has(key)) continue

    const section = findSection(structure, f.definedUnder ?? '')
    if (!section) continue

    const count = countOccurrences(prose, term) - countOccurrences(section.title, term)
    // Present at all, somewhere other than its own heading — otherwise there is
    // no occurrence to mark up
    if (count < 1) continue

    out.set(key, { term, section, count })
  }

  return [...out.values()].sort((a, b) => b.count - a.count)
}

/**
 * Turn the agent's field names into facets.
 *
 * `detectFacets` finds repeated *whole-line bold* sub-headings, because that is
 * what agent-written documents happen to use. A document that repeats its
 * fields as real H3s, or as `字段：` prefixes, is invisible to it. Here the
 * names come from something that read the document, and this side only counts
 * which sections carry each one.
 */
export function locateFacets(structure: DocumentStructure, fields: string[]): Facet[] {
  const out: Facet[] = []

  for (const field of fields) {
    const label = typeof field === 'string' ? field.trim() : ''
    if (!label) continue
    const want = normalise(label)

    let count = 0
    for (const top of structure.sections) {
      if (top.children.some((c) => normalise(c.title).includes(want))) count++
    }
    // A field present in one section is not a repeated schema; there is nothing
    // to project across
    if (count < 2) continue

    out.push({
      key: want,
      label,
      count,
      coverage: count / Math.max(1, structure.sections.length),
    })
  }

  return out.sort((a, b) => b.count - a.count)
}

/**
 * Build a matcher for the notation the agent reported.
 *
 * The examples are escaped literally and generalised only where the document
 * itself shows a number varying — so `§4.1` and `见 G5` become patterns for
 * their own families without a hand-written rule for either. This is what
 * replaces the runtime letter-prefix hack: the notation is observed, not guessed.
 */
export function notationPattern(examples: string[]): RegExp | null {
  const parts = new Set<string>()

  for (const raw of examples) {
    const ex = typeof raw === 'string' ? raw.trim() : ''
    // A reference token, not a sentence containing one. Asked for the token and
    // got "理由在 §9" back once, which compiled into a regex that matched that
    // one phrase and no other reference in the document — worse than no pattern,
    // because the capability would be on and almost nothing would be clickable.
    if (!ex || ex.length > 12 || /\s/.test(ex)) continue
    // Escape everything, then let digit runs stand for any number
    const escaped = ex.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const generalised = escaped.replace(/\d+(?:\\?\.\d+)*/g, '\\d+(?:\\.\\d+)*')
    parts.add(generalised)
  }

  if (!parts.size) return null
  try {
    return new RegExp(`(?:${[...parts].join('|')})`, 'g')
  } catch {
    return null
  }
}

export interface LocatedVerdict {
  terms: GlossaryTerm[]
  facets: Facet[]
  refPattern: RegExp | null
}

export function locate(structure: DocumentStructure, verdict: Verdict): LocatedVerdict {
  return {
    terms: locateTerms(structure, verdict.terms ?? []),
    facets: locateFacets(structure, verdict.facetFields ?? []),
    refPattern: notationPattern(verdict.crossrefNotation?.examples ?? []),
  }
}
