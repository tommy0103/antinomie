import { sectionIdFromPath } from './ids'
import { addStats, computeStats, emptyStats } from './stats'
import type { DocumentStructure, Section, SectionMarks } from './types'

/**
 * Cut raw markdown into a section tree.
 *
 * Three kinds of heading are recognised:
 *   1. ATX headings (`## foo`) — never inside a fenced code block
 *   2. Setext headings (underlined)
 *   3. **Pseudo-headings** — a short whole-line bold phrase on its own paragraph
 *
 * The third kind is the main reason this parser exists. Long agent-generated
 * documents love whole-line bold to separate logical parts instead of an H3
 * (in the bundled sample, all three repeated fields are written that way).
 * Without recognising them, repeated-schema detection fails completely and the
 * document looks like a pile of sections with no internal structure.
 */

interface HeadingEntry {
  line: number
  level: number
  rawTitle: string
  isPseudo: boolean
}

/** Length ceiling for a pseudo-heading: longer than this reads as an emphasised
 * sentence rather than a sub-heading */
const PSEUDO_MAX_LENGTH = 40

const ATX_RE = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/
const SETEXT_RE = /^ {0,3}(=+|-+)[ \t]*$/
const PSEUDO_RE = /^\*\*([^*\s].*?)\*\*$/
const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})/
const FENCE_CLOSE_RE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/

/** Whether a line can serve as the underlined line of a setext heading */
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

  // The CJK literals below are document *content* being matched, not UI copy:
  // Chinese reading lists mark de-emphasised sections with these words.
  const firstBodyLine = body.split('\n').find((l) => l.trim())?.trim() ?? ''
  const optional =
    /[（(【[]?\s*(选读|可选|按需|optional)/i.test(rawTitle) ||
    /^[（(【[]?\s*(选读|可选|按需)/.test(firstBodyLine)

  return { title: stripInlineMarkup(title) || stripInlineMarkup(rawTitle), marks: { stars, note, optional } }
}

/** Scan out all heading candidates. Fence state is tracked here in one place so
 * that a `#` inside a code block is never mistaken for a heading. */
function scanHeadings(lines: string[], from: number): HeadingEntry[] {
  const entries: HeadingEntry[] = []
  let fence: string | null = null
  /** Level of the nearest real heading; pseudo-heading levels derive from it */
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
      // The previous line was already scanned as a paragraph; reclassify it as a heading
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

/** Assemble the flat heading sequence into a tree with a stack, then backfill
 * body / content / stats */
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

  // body can only be computed once children are known: it is this section's own
  // prose, ending at the first child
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

  // A unique, leading, shallowest heading is treated as the document title rather
  // than a section. That way the H2s become genuine top-level sections instead of
  // gaining a level of indentation under a lone H1.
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
