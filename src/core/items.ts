import { hashString } from './ids'
import type { DocumentStructure, Section } from './types'

/**
 * Checkable item extraction.
 *
 * The endgame of a reading list is not "finish reading it" but "pick out what to
 * act on". The bold-led list items are exactly those things — but markdown
 * renders them as dozens of unrelated lines, neither checkable nor surveyable.
 *
 * No attempt is made to guess which entry is a citation and which is a term:
 * once grouped by the section they belong to, the grouping itself supplies the
 * semantics (items under "What to read" are citations, items under "Key
 * vocabulary" are terms). `kind` is only a typographic-weight heuristic; getting
 * it wrong costs nothing.
 */

export type ItemKind = 'reference' | 'term' | 'item'

export interface DocItem {
  id: string
  /** The bold portion, with inline markup stripped */
  label: string
  /** The rest of the entry, including continuation lines */
  detail: string
  url: string | null
  year: number | null
  kind: ItemKind
  line: number
  /** Deepest owning section — usually a pseudo-heading such as "What to read" */
  parentId: string | null
  parentTitle: string
  topSectionId: string | null
  topSectionTitle: string
}

const LIST_ITEM_RE = /^(\s*)(?:[-*+]|\d+[.)])[ \t]+(.*)$/
const LEADING_BOLD_RE = /^\*\*([^*].*?)\*\*/
const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})/
const FENCE_CLOSE_RE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/
const URL_IN_TEXT_RE = /(?:<((?:https?):\/\/[^>\s]+)>)|(?:\]\((https?:\/\/[^)\s]+)\))|(\bhttps?:\/\/[^\s<>()「」，。、）]+)/

function strip(text: string): string {
  return text
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]*)\*\*/g, '$1')
    .replace(/__([^_]*)__/g, '$1')
    .replace(/(^|[^_])_([^_]+)_/g, '$1$2')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1$2')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<((?:https?|mailto):[^>\s]+)>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function classify(boldRaw: string, detail: string): ItemKind {
  const hasYear = /\((?:19|20)\d{2}\)/.test(boldRaw)
  const hasQuotedTitle = /["“][^"”]{6,}["”]/.test(boldRaw)
  const hasVenue = /_[^_]{3,}_/.test(boldRaw)
  const hasAuthors = /[A-Z][a-zà-ÿ]+(?:\s+(?:&|et al\.?|and)\s+|,\s*)[A-Z]/.test(boldRaw)
  if (hasYear || hasQuotedTitle || hasVenue || (hasAuthors && boldRaw.length > 14)) return 'reference'

  // A leading bold term followed by a colon is a definition, not a citation
  const isDefinition = /^\s*[：:—-]/.test(detail)
  if (isDefinition && strip(boldRaw).length <= 28) return 'term'

  return 'item'
}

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

export function extractItems(structure: DocumentStructure): DocItem[] {
  const lines = structure.lines
  const items: DocItem[] = []
  const seen = new Set<string>()
  let fence: string | null = null

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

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

    const li = line.match(LIST_ITEM_RE)
    if (!li) continue

    const indent = li[1].length
    const content = li[2]
    const bold = content.match(LEADING_BOLD_RE)
    if (!bold) continue

    // Collect continuation lines: indented deeper than the marker, until a blank
    // line or a sibling item
    const parts = [content.slice(bold[0].length)]
    let j = i + 1
    for (; j < lines.length; j++) {
      const next = lines[j]
      if (!next.trim()) break
      const nextIndent = next.length - next.trimStart().length
      if (nextIndent <= indent) break
      parts.push(next.trim())
    }

    const detailRaw = parts.join(' ')
    const block = `${content} ${detailRaw}`
    const urlMatch = block.match(URL_IN_TEXT_RE)
    const yearMatch = bold[1].match(/\((19|20)(\d{2})\)/)

    const label = strip(bold[1])
    const key = `${label}::${indent}`
    if (seen.has(key)) continue
    seen.add(key)

    const { deep, top } = locate(structure, i)

    items.push({
      id: `i${hashString(`${label}${i}`)}`,
      label,
      // A connective punctuation right after the bold label (", _The Computer
      // Journal_") should not lead the detail text
      detail: strip(detailRaw).replace(/^[：:—\-–,，、；;\s]+/, ''),
      url: urlMatch ? (urlMatch[1] ?? urlMatch[2] ?? urlMatch[3] ?? null) : null,
      year: yearMatch ? Number(`${yearMatch[1]}${yearMatch[2]}`) : null,
      kind: classify(bold[1], parts[0] ?? ''),
      line: i,
      parentId: deep?.id ?? null,
      parentTitle: deep?.title ?? '(preamble)',
      topSectionId: top?.id ?? null,
      topSectionTitle: top?.title ?? '(preamble)',
    })
  }

  return items
}

export interface ItemGroup {
  sectionId: string | null
  title: string
  /** Sub-groups within this group, keyed by the deepest owning section */
  subgroups: Array<{ title: string; items: DocItem[] }>
  total: number
}

export function groupItems(items: DocItem[]): ItemGroup[] {
  const groups: ItemGroup[] = []
  const index = new Map<string, ItemGroup>()

  for (const item of items) {
    const key = item.topSectionId ?? '__lead__'
    let group = index.get(key)
    if (!group) {
      group = { sectionId: item.topSectionId, title: item.topSectionTitle, subgroups: [], total: 0 }
      index.set(key, group)
      groups.push(group)
    }
    let sub = group.subgroups.find((s) => s.title === item.parentTitle)
    if (!sub) {
      sub = { title: item.parentTitle, items: [] }
      group.subgroups.push(sub)
    }
    sub.items.push(item)
    group.total++
  }

  return groups
}
