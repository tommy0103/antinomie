import { hashString } from './ids'
import type { DocumentStructure, Section } from './types'

/**
 * 可勾选条目抽取。
 *
 * 一份阅读清单的终局不是「读完它」，而是「从里面挑出该做的事」。文档里那些
 * 加粗开头的列表项就是这些事——但 markdown 把它们渲染成了正文里彼此无关的
 * 几十行，既不能勾选，也没法一览。
 *
 * 这里不去猜哪条是文献、哪条是术语：按所属节分组之后，分组本身就提供了语义
 * （「读什么」下面的是文献，「关键词汇」下面的是术语）。kind 只是一个用于排版
 * 强弱的启发式，判错了也不影响可用性。
 */

export type ItemKind = 'reference' | 'term' | 'item'

export interface DocItem {
  id: string
  /** 加粗部分，已剥离行内标记 */
  label: string
  /** 该条目的其余内容，含续行 */
  detail: string
  url: string | null
  year: number | null
  kind: ItemKind
  line: number
  /** 最深的所属节，通常就是「读什么」这类伪标题 */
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

  // 「**negative variability**：先建 150% 模型」这类是术语解释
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

    // 收集续行：缩进比列表标记更深、且未遇到空行或同级条目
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
      // 加粗标题之后紧跟的连接标点（「，_The Computer Journal_」）不该出现在说明开头
      detail: strip(detailRaw).replace(/^[：:—\-–,，、；;\s]+/, ''),
      url: urlMatch ? (urlMatch[1] ?? urlMatch[2] ?? urlMatch[3] ?? null) : null,
      year: yearMatch ? Number(`${yearMatch[1]}${yearMatch[2]}`) : null,
      kind: classify(bold[1], parts[0] ?? ''),
      line: i,
      parentId: deep?.id ?? null,
      parentTitle: deep?.title ?? '（引言）',
      topSectionId: top?.id ?? null,
      topSectionTitle: top?.title ?? '（引言）',
    })
  }

  return items
}

export interface ItemGroup {
  sectionId: string | null
  title: string
  /** 该组内按最深所属节再分的小组标题，如「读什么」 */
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
