import { hashString } from './ids'
import type { DocumentStructure, Section } from './types'

/**
 * Link aggregation.
 *
 * A reading list scatters dozens of external links through its prose. They are
 * really one checkable list, but they get rendered as unrelated blue words.
 * This collects them and groups them by the top-level section they sit in.
 */

export interface DocLink {
  id: string
  url: string
  /** Link text; empty for autolinks and bare URLs */
  text: string
  /** Context from the line the link sits on, with markdown stripped */
  context: string
  line: number
  sectionId: string | null
  topSectionId: string | null
  topSectionTitle: string
}

const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})/
const FENCE_CLOSE_RE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/
const INLINE_LINK_RE = /(!?)\[([^\]]*)\]\((<?)([^)\s<>]+)\3[^)]*\)/g
const AUTOLINK_RE = /<((?:https?|mailto):[^>\s]+)>/g
const BARE_URL_RE = /(?<![("<[])\bhttps?:\/\/[^\s<>()「」，。、）]+/g

function contextOf(line: string): string {
  return line
    .replace(/^[\s>*+-]*(?:\d+[.)])?\s*/, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]*)\*\*/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<((?:https?|mailto):[^>\s]+)>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Find the deepest section containing a line, plus its top-level ancestor */
function locate(structure: DocumentStructure, line: number): { deep: Section | null; top: Section | null } {
  let top: Section | null = null
  for (const s of structure.sections) {
    if (line >= s.startLine && line < s.endLine) {
      top = s
      break
    }
  }
  let deep: Section | null = null
  for (const s of structure.flat) {
    if (line >= s.startLine && line < s.endLine) deep = s
  }
  return { deep, top }
}

export function extractLinks(structure: DocumentStructure): DocLink[] {
  const links: DocLink[] = []
  const seen = new Set<string>()
  let fence: string | null = null

  structure.lines.forEach((line, index) => {
    if (fence !== null) {
      const close = line.match(FENCE_CLOSE_RE)
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length) fence = null
      return
    }
    const open = line.match(FENCE_OPEN_RE)
    if (open) {
      fence = open[1]
      return
    }

    const found: Array<{ url: string; text: string }> = []

    for (const m of line.matchAll(INLINE_LINK_RE)) {
      if (m[1] === '!') continue // images are not reference links
      found.push({ url: m[4], text: m[2] })
    }
    for (const m of line.matchAll(AUTOLINK_RE)) {
      found.push({ url: m[1], text: '' })
    }
    // Bare URLs: mask out what the two rules above already captured, to avoid duplicates
    const residue = line.replace(INLINE_LINK_RE, ' ').replace(AUTOLINK_RE, ' ')
    for (const m of residue.matchAll(BARE_URL_RE)) {
      found.push({ url: m[0], text: '' })
    }

    if (!found.length) return
    const { deep, top } = locate(structure, index)
    const context = contextOf(line)

    for (const f of found) {
      const url = f.url.replace(/[.,;:]$/, '')
      if (!/^(https?:|mailto:)/i.test(url)) continue
      if (seen.has(url)) continue
      seen.add(url)
      links.push({
        id: `l${hashString(url)}`,
        url,
        text: f.text.trim(),
        context,
        line: index,
        sectionId: deep?.id ?? null,
        topSectionId: top?.id ?? null,
        topSectionTitle: top?.title ?? '(preamble)',
      })
    }
  })

  return links
}

export interface LinkGroup {
  sectionId: string | null
  title: string
  links: DocLink[]
}

export function groupLinks(links: DocLink[]): LinkGroup[] {
  const groups: LinkGroup[] = []
  const index = new Map<string, LinkGroup>()
  for (const link of links) {
    const key = link.topSectionId ?? '__lead__'
    let group = index.get(key)
    if (!group) {
      group = { sectionId: link.topSectionId, title: link.topSectionTitle, links: [] }
      index.set(key, group)
      groups.push(group)
    }
    group.links.push(link)
  }
  return groups
}

/** Source hostname, shown in the link panel */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url.slice(0, 32)
  }
}
