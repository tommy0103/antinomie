import type { DocumentStructure, Section } from './types'

/**
 * 全文检索。
 *
 * 只读阅读器里的搜索有一个额外职责：命中落在折叠着的节里时，要能把那一节
 * 精确地指出来并展开。因此这里返回的是「按节聚合的命中」，而不是一串行号。
 */

export interface SearchSnippet {
  before: string
  match: string
  after: string
}

export interface SearchHit {
  section: Section | null
  /** 引言部分的命中 section 为 null */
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
  if (lead.count) hits.push({ section: null, title: '引言', count: lead.count, snippets: lead.snippets })

  for (const section of structure.flat) {
    // 用 body 而不是 content：否则一次命中会在每一层祖先上各记一次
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
