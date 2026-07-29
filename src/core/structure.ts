import { sectionIdFromPath } from './ids'
import { addStats, computeStats, emptyStats } from './stats'
import type { DocumentStructure, Section, SectionMarks } from './types'

/**
 * 把原始 markdown 切成节树。
 *
 * 三类节标题会被识别：
 *   1. ATX 标题（`## foo`）—— 围栏代码块内的一律不算
 *   2. Setext 标题（下划线式）
 *   3. **伪标题** —— 整行加粗且独占一段的短句
 *
 * 第三类是这个解析器存在的主要理由。agent 产出的长文档极爱用整行加粗来分隔
 * 逻辑段落而不用 H3（本项目内置样例里的「为什么和你有关 / 读什么 / 带走什么」
 * 全部是这种形态）。不识别它，重复 schema 检测就完全失效，文档在结构上看起来
 * 就是一堆没有内部层次的大节。
 */

interface HeadingEntry {
  line: number
  level: number
  rawTitle: string
  isPseudo: boolean
}

/** 伪标题的长度上限：再长就更像正文的强调句而不是小标题 */
const PSEUDO_MAX_LENGTH = 40

const ATX_RE = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/
const SETEXT_RE = /^ {0,3}(=+|-+)[ \t]*$/
const PSEUDO_RE = /^\*\*([^*\s].*?)\*\*$/
const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})/
const FENCE_CLOSE_RE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/

/** 一行是否可以充当 setext 标题的「被下划线的那一行」 */
function canBeSetextSubject(line: string): boolean {
  const t = line.trim()
  if (!t) return false
  if (/^#{1,6}(\s|$)/.test(t)) return false
  if (/^[-*+]\s/.test(t)) return false
  if (/^\d+[.)]\s/.test(t)) return false
  if (t.startsWith('>')) return false
  if (t.startsWith('|')) return false
  if (/^(`{3,}|~{3,})/.test(t)) return false
  return true
}

function stripInlineMarkup(text: string): string {
  return text
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]*)\*\*/g, '$1')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1$2')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<(https?:\/\/[^>]+)>/g, '$1')
    .trim()
}

function parseMarks(rawTitle: string, body: string): { title: string; marks: SectionMarks } {
  const stars = (rawTitle.match(/★/g) ?? []).length

  let title = rawTitle
  let note: string | null = null

  if (stars > 0) {
    const last = rawTitle.lastIndexOf('★')
    title = rawTitle.slice(0, rawTitle.indexOf('★')).trim()
    const tail = rawTitle.slice(last + 1).trim()
    note = tail ? tail.replace(/^[（(【[]|[）)】\]]$/g, '').trim() || null : null
  }

  const firstBodyLine = body.split('\n').find((l) => l.trim())?.trim() ?? ''
  const optional =
    /[（(【[]?\s*(选读|可选|按需|optional)/i.test(rawTitle) ||
    /^[（(【[]?\s*(选读|可选|按需)/.test(firstBodyLine)

  return { title: stripInlineMarkup(title) || stripInlineMarkup(rawTitle), marks: { stars, note, optional } }
}

/** 扫描出全部标题候选。围栏状态在这里统一维护，避免代码块里的 `#` 被误判。 */
function scanHeadings(lines: string[], from: number): HeadingEntry[] {
  const entries: HeadingEntry[] = []
  let fence: string | null = null
  /** 最近一个「真实」标题的层级，伪标题的层级由它推导 */
  let lastRealLevel = 0

  for (let i = from; i < lines.length; i++) {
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

    const atx = line.match(ATX_RE)
    if (atx) {
      const level = atx[1].length
      lastRealLevel = level
      entries.push({ line: i, level, rawTitle: (atx[2] ?? '').replace(/\s+#+\s*$/, '').trim(), isPseudo: false })
      continue
    }

    const setext = line.match(SETEXT_RE)
    if (setext && i > from && canBeSetextSubject(lines[i - 1])) {
      // 上一行已经作为普通段落被扫过，这里把它改判为标题
      const level = setext[1][0] === '=' ? 1 : 2
      lastRealLevel = level
      entries.push({ line: i - 1, level, rawTitle: lines[i - 1].trim(), isPseudo: false })
      continue
    }

    const pseudo = line.match(PSEUDO_RE)
    if (pseudo) {
      const inner = pseudo[1].trim()
      const prevBlank = i === from || !lines[i - 1].trim()
      const nextBlank = i === lines.length - 1 || !lines[i + 1].trim()
      if (prevBlank && nextBlank && stripInlineMarkup(inner).length <= PSEUDO_MAX_LENGTH) {
        entries.push({
          line: i,
          level: Math.min(6, (lastRealLevel || 1) + 1),
          rawTitle: inner,
          isPseudo: true,
        })
      }
    }
  }

  return entries
}

function sliceLines(lines: string[], start: number, end: number): string {
  return lines.slice(start, end).join('\n').replace(/^\n+/, '').replace(/\s+$/, '')
}

/** 用栈把扁平的标题序列组装成树，并回填 body / content / stats */
function buildTree(entries: HeadingEntry[], lines: string[]): { roots: Section[]; flat: Section[] } {
  const roots: Section[] = []
  const stack: Section[] = []
  const flat: Section[] = []
  const seen = new Set<string>()

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i]

    let endLine = lines.length
    for (let j = i + 1; j < entries.length; j++) {
      if (entries[j].level <= e.level) {
        endLine = entries[j].line
        break
      }
    }

    while (stack.length && stack[stack.length - 1].level >= e.level) stack.pop()
    const parent = stack[stack.length - 1]

    const content = sliceLines(lines, e.line + 1, endLine)
    const { title, marks } = parseMarks(e.rawTitle, content)
    const path = [...(parent?.path ?? []), title]

    const section: Section = {
      id: sectionIdFromPath(path, seen),
      level: e.level,
      title,
      rawTitle: e.rawTitle,
      marks,
      isPseudo: e.isPseudo,
      body: '',
      content,
      children: [],
      path,
      startLine: e.line,
      endLine,
      stats: emptyStats(),
    }

    if (parent) parent.children.push(section)
    else roots.push(section)
    stack.push(section)
    flat.push(section)
  }

  // body 需要在子节确定之后才能算：它是「自己的正文」，止于第一个子节
  for (const s of flat) {
    const bodyEnd = s.children.length ? s.children[0].startLine : s.endLine
    s.body = sliceLines(lines, s.startLine + 1, bodyEnd)
    s.stats = computeStats(s.content)
  }

  return { roots, flat }
}

function collectFlat(sections: Section[], out: Section[] = []): Section[] {
  for (const s of sections) {
    out.push(s)
    collectFlat(s.children, out)
  }
  return out
}

export function parseStructure(raw: string): DocumentStructure {
  const normalized = raw.replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')

  // frontmatter
  let bodyStart = 0
  let frontmatter: string | null = null
  if (lines[0]?.trim() === '---') {
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') {
        frontmatter = lines.slice(1, i).join('\n')
        bodyStart = i + 1
        break
      }
    }
  }

  const entries = scanHeadings(lines, bodyStart)
  const { roots } = buildTree(entries, lines)

  let title: string | null = null
  let sections = roots
  let lead = entries.length ? sliceLines(lines, bodyStart, entries[0].line) : sliceLines(lines, bodyStart, lines.length)

  // 唯一且居首的最浅标题被当作「文档标题」而不是一个节。
  // 这样 14 个 H2 才能成为真正的顶层节，而不是挂在一个 H1 底下多一层缩进。
  const realRoots = roots.filter((s) => !s.isPseudo)
  if (realRoots.length === 1 && roots.length === 1 && roots[0].children.length > 0 && !roots[0].isPseudo) {
    title = roots[0].title
    lead = [lead, roots[0].body].filter(Boolean).join('\n\n')
    sections = roots[0].children
  }

  const flat = collectFlat(sections)
  const stats = sections.map((s) => s.stats).reduce(addStats, computeStats(lead))

  return {
    title,
    frontmatter,
    lead,
    sections,
    flat,
    raw: normalized,
    lines,
    stats,
  }
}
