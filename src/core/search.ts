import type { DocumentStructure, Section } from './types'

/**
 * Full-text search.
 *
 * Search in a read-only reader carries one extra duty: when a hit lands inside
 * a collapsed section, it has to be able to name that section and expand it.
 * Hence hits are aggregated per section rather than returned as a list of lines.
 */

export interface SearchSnippet {
  before: string
  match: string
  after: string
}

export interface SearchHit {
  section: Section | null
  /** Hits in the preamble carry a null section */
  title: string
  count: number
  snippets: SearchSnippet[]
}

const SNIPPET_RADIUS = 36
const MAX_SNIPPETS_PER_SECTION = 3

function collect(text: string, query: string): { count: number; snippets: SearchSnippet[] } {
  const haystack = text.toLowerCase()
  const needle = query.toLowerCase()
  const snippets: SearchSnippet[] = []
  let count = 0
  let from = 0

  for (;;) {
    const at = haystack.indexOf(needle, from)
    if (at === -1) break
    count++
    if (snippets.length < MAX_SNIPPETS_PER_SECTION) {
      const start = Math.max(0, at - SNIPPET_RADIUS)
      const end = Math.min(text.length, at + needle.length + SNIPPET_RADIUS)
      snippets.push({
        before: (start > 0 ? '…' : '') + text.slice(start, at).replace(/\s+/g, ' '),
        match: text.slice(at, at + needle.length),
        after: text.slice(at + needle.length, end).replace(/\s+/g, ' ') + (end < text.length ? '…' : ''),
      })
    }
    from = at + needle.length
  }

  return { count, snippets }
}

export function search(structure: DocumentStructure, query: string): SearchHit[] {
  const q = query.trim()
  if (q.length < 1) return []

  const hits: SearchHit[] = []

  const lead = collect(structure.lead, q)
  if (lead.count) hits.push({ section: null, title: 'Preamble', count: lead.count, snippets: lead.snippets })

  for (const section of structure.flat) {
    // Use body, not content: otherwise one hit would be counted again on every ancestor
    const source = `${section.rawTitle}\n${section.body}`
    const found = collect(source, q)
    if (found.count) {
      hits.push({ section, title: section.title, count: found.count, snippets: found.snippets })
    }
  }

  return hits
}

export function totalMatches(hits: SearchHit[]): number {
  return hits.reduce((sum, h) => sum + h.count, 0)
}
