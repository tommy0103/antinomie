import { hashString } from './ids'
import type { DocumentStructure, Section } from './types'

/**
 * 全文链接聚合。
 *
 * 一份阅读清单里散落着几十条外链，它们本质上是一份可勾选的清单，
 * 却被渲染成了正文里彼此无关的蓝字。这里把它们收拢，按所属大节分组。
 */

export interface DocLink {
  id: string
  url: string
  /** 链接文本；自动链接与裸 URL 时为空 */
  text: string
  /** 链接所在行的上下文（去掉 markdown 标记后的一段） */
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

/** 找到包含某一行的最深节与其顶层祖先 */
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
      if (m[1] === '!') continue // 图片不算引用链接
      found.push({ url: m[4], text: m[2] })
    }
    for (const m of line.matchAll(AUTOLINK_RE)) {
      found.push({ url: m[1], text: '' })
    }
    // 裸 URL：先把已经被上面两条捕获的部分挖掉，避免重复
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
        topSectionTitle: top?.title ?? '（引言）',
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

/** 用于在链接面板里显示来源域名 */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url.slice(0, 32)
  }
}
