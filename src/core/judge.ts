import { CAPABILITY_IDS, type CapabilityId } from './capabilities'
import type { CrossRefGraph } from './crossrefs'
import type { Facet } from './facets'
import type { TermClaim } from './glossary'
import type { DocItem } from './items'
import type { DocumentStructure } from './types'

/**
 * The judge: the one layer that is allowed to be semantic.
 *
 * Every other module here is string statistics, and that was a deliberate
 * property — millisecond-fast, offline, reproducible. This one is not, and the
 * reason is specific rather than fashionable.
 *
 * `shape.ts` scores a document with five hand-written signals and returns one
 * of two values. But "how should this document be read" was always a semantic
 * judgment; the scorecard is a cheap proxy for it, and the proxy keeps failing
 * in the same way. Each failure was patched with another rule: many-short-
 * sections had to be conditioned on item density, `§N` had to grow a letter-
 * prefix rule, and term detection never generalised past Latin at all, because
 * only Latin has free word boundaries. Patching the proxy does not converge, because the
 * thing being approximated is meaning.
 *
 * So the judgment is delegated — but only the judgment. Two constraints keep
 * this from becoming "ask a model to read the document":
 *
 * 1. **Every claim is checked against the document.** Capabilities come from a
 *    closed enum. Terms are named freely — but each one has to name the section
 *    that defines it, that heading has to actually contain the word, and the
 *    word has to recur in the prose (`resolveTerms`). A claim that fails is
 *    dropped, so a hallucinated term cannot reach the UI.
 *
 *    Checking beats enumerating here. Handing the judge a pre-segmented
 *    candidate list would have meant picking Chinese word boundaries with yet
 *    another heuristic — the exact failure being routed around. Downstream,
 *    hover preview, return stack and jump targets all still resolve through the
 *    deterministic layer and cannot be corrupted by the model.
 *
 * 2. **The brief is the whole document, and the gate is consent.**
 *    An earlier version sent only headings and counts, on the theory that this
 *    was a privacy boundary. It is not one: an outline is most of what a
 *    document gives away — the leak this project already had was a screenshot
 *    whose outline rail was legible. Meanwhile the redaction cost real accuracy.
 *    With headings alone the judge could see `itemCount: 66` but not what the 66
 *    items were, could not tell a bibliography from a list of arguments, and
 *    turned the checklist off on the one document the whole project began with.
 *
 *    So the redaction is gone and the consent gate does the work it was always
 *    doing. The judge never runs on an uploaded document until the reader turns
 *    it on, and what that switch means is stated plainly rather than softened by
 *    a partial redaction that bought nothing.
 *
 * What is left over is the part statistics genuinely can do: cutting sections,
 * fence-awareness, counting occurrences, resolving `§N`. None of that is
 * delegated, and none of it stops working when the judge is off.
 */

/** Bounded so a large document cannot blow up the brief */
const MAX_HEADINGS = 200
/**
 * Source cap. Past this the judge gets a prefix and is told so — a truncated
 * document it knows is truncated beats a silently partial one, and an unbounded
 * upload on a public demo is someone else's bill.
 */
const MAX_SOURCE_CHARS = 60_000

export interface BriefHeading {
  /** Index into the flat section list, so a verdict can point back */
  i: number
  depth: number
  title: string
  minutes: number
  /** Whole-line bold rather than a real heading — very common in agent output */
  pseudo?: true
}

/**
 * Everything the judge sees. Deliberately a flat, boring record: it is the
 * privacy boundary, so it should be possible to read one screen of it and know
 * exactly what leaves the browser.
 */
export interface DocumentBrief {
  title: string | null
  sections: number
  minutes: number
  headings: BriefHeading[]
  headingsOmitted: number
  itemsPerSection: number
  codePerSection: number
  itemCount: number
  facets: string[]
  crossrefs: number
  dangling: number
  /** The document itself. Truncated at MAX_SOURCE_CHARS; see sourceTruncated */
  source: string
  sourceTruncated: boolean
}

export interface JudgedCapability {
  id: CapabilityId
  on: boolean
  /** Shown verbatim in the settings panel, so it is written for a reader */
  reason: string
}

export interface Judgment {
  /** Free-form short label — the judge is not limited to reference/prose */
  kind: string
  /** Why this document is that kind */
  kindReason: string
  fold: 'all' | 'none'
  capabilities: JudgedCapability[]
  /** Terms the judge says the document defines; verified before use */
  terms: TermClaim[]
}

export interface BriefInput {
  structure: DocumentStructure
  facets: Facet[]
  items: DocItem[]
  crossrefs: CrossRefGraph
}

function round(n: number, places = 1): number {
  const f = 10 ** places
  return Math.round(n * f) / f
}

export function buildBrief({
  structure,
  facets,
  items,
  crossrefs,
}: BriefInput): DocumentBrief {
  const sections = structure.sections.length || 1
  const flat = structure.flat

  const headings = flat.slice(0, MAX_HEADINGS).map<BriefHeading>((s, i) => ({
    i,
    depth: s.path.length - 1,
    title: s.title,
    minutes: round(s.stats.readingMinutes),
    ...(s.isPseudo ? { pseudo: true as const } : {}),
  }))

  return {
    title: structure.title,
    sections: structure.sections.length,
    minutes: round(structure.stats.readingMinutes),
    headings,
    headingsOmitted: Math.max(0, flat.length - headings.length),
    itemCount: items.length,
    itemsPerSection: round(items.length / sections),
    codePerSection: round(
      structure.sections.reduce((sum, s) => sum + s.stats.codeBlocks, 0) / sections,
    ),
    facets: facets.map((f) => f.label),
    crossrefs: crossrefs.refs.length,
    dangling: crossrefs.dangling.length,
    source: structure.lines.join('\n').slice(0, MAX_SOURCE_CHARS),
    sourceTruncated: structure.lines.join('\n').length > MAX_SOURCE_CHARS,
  }
}

/**
 * JSON Schema for the response.
 *
 * `capabilities` is the full enum and every field is required, so a verdict is
 * never partially specified — a capability the judge forgot to mention would
 * otherwise silently fall back to a rule, which is the confusing case where the
 * settings panel says one thing and the UI does another.
 */
export const JUDGMENT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['kind', 'kindReason', 'fold', 'capabilities', 'terms'],
  properties: {
    kind: { type: 'string', description: '文档形态，2–6 个汉字，例如「参考清单」「设计文档」「运行手册」' },
    kindReason: { type: 'string', description: '一句话说明依据，中文，写给读者看' },
    fold: { type: 'string', enum: ['all', 'none'], description: '打开时全部折叠还是全部展开' },
    capabilities: {
      type: 'array',
      description: '必须为每一项能力给出判定，不能遗漏',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'on', 'reason'],
        properties: {
          id: { type: 'string', enum: [...CAPABILITY_IDS] },
          on: { type: 'boolean' },
          reason: { type: 'string', description: '中文，一句话，说明凭什么成立或不成立' },
        },
      },
    },
    terms: {
      type: 'array',
      description:
        '本文自己定义、并在后文反复使用的词汇。term 必须原样出现在它的定义处标题里，section 是该标题在 headings 里的 i。宁缺毋滥。',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['term', 'section'],
        properties: {
          term: { type: 'string', description: '术语本身，不含标号和分隔符' },
          section: { type: 'integer', description: '定义处标题的 i' },
        },
      },
    },
  },
} as const

export const JUDGE_SYSTEM = `你是一个 markdown 阅读器的判官。你不与用户对话，也不生成正文——你只决定这份文档该用哪些阅读能力来读。

你看到的是文档全文，外加一份已经算好的结构统计（节数、条目数、重复字段、引用数）。统计数字以简报为准，不要自己数。

要点：
- 能力必须为这份文档辩护，不能沿用。条目勾选之所以存在，是因为参考清单里每条都是一件待办；论证型文档里的列表项只是被强调的论点，勾掉它什么也不代表。
- 判错的代价不对称：多开一个不适用的能力，会让读者以为那些列表项是待办事项——**指错地方比不可点更糟**。拿不准就关掉。
- 术语指「本文自己定义、并在后文反复使用的词汇」。通用词（问题、方案、正文、设计、流程）不是术语，即使它反复出现。判断依据是这个词在本文中是否被赋予了特定含义。
- reason 是直接显示给读者的，用中文写一句话，说清凭什么。
- **reason 里不要出现任何数字或数量词**（包括「十五个」「三处」这类）。简报里的统计数字界面上已经另行显示，你复述一遍只会有说错的风险；说它意味着什么，不要说它是多少。`

export function buildJudgePrompt(brief: DocumentBrief): string {
  const { source, sourceTruncated, ...stats } = brief
  return `请判定这份文档。

结构统计（已算好，以此为准）：
${JSON.stringify(stats, null, 1)}

文档全文${sourceTruncated ? '（过长，只给出前一部分）' : ''}：
<document>
${source}
</document>

能力清单及其含义：
- fold「大纲即文档」：打开时折叠所有节，正文是按需展开的抽屉。参考型文档的救星，论证型文档的灾难——把连续论证切成 N 个抽屉，等于要求读者点 N 次去读一段本该一口气读完的东西。
- progress「读到哪了」：记录读到哪一节。长文档几乎总是跨多次阅读。
- sectionMarks「每节三态标记」：手动标记已读/跳过。这是待办隐喻，只在「节本身是一件要处理的事」时成立。「跳过一段论证」讲不通。
- checklist「条目勾选」：把加粗列表项当作待办逐条勾选。只在列表项确实是待办时成立。
- facets「分面重投影」：按重复字段重新投影全文。需要检测到重复 schema（见简报的 facets）。
- crossrefs「交叉引用」：§N 悬停预览、就地展开、返回栈、悬空检测。需要文档确实引用自己。
- glossary「术语表」：术语标记 + 跳回定义处。需要至少 3 个真正的自定义术语。`
}

/** Guards against a malformed or hostile response before it reaches the UI */
export function validateJudgment(raw: unknown, brief: DocumentBrief): Judgment | null {
  if (!raw || typeof raw !== 'object') return null
  const j = raw as Record<string, unknown>

  if (typeof j.kind !== 'string' || !j.kind.trim()) return null
  if (j.fold !== 'all' && j.fold !== 'none') return null
  if (!Array.isArray(j.capabilities) || !Array.isArray(j.terms)) return null

  const allowed = new Set<string>(CAPABILITY_IDS)
  const capabilities: JudgedCapability[] = []
  for (const c of j.capabilities) {
    if (!c || typeof c !== 'object') continue
    const { id, on, reason } = c as Record<string, unknown>
    if (typeof id !== 'string' || !allowed.has(id)) continue
    if (typeof on !== 'boolean' || typeof reason !== 'string') continue
    capabilities.push({ id: id as CapabilityId, on, reason })
  }
  // A partial verdict is worse than none: the UI would mix judged and ruled
  // capabilities while the panel claims a single source
  if (capabilities.length !== CAPABILITY_IDS.length) return null

  // Shape and bounds only. Whether a term is real is decided by `resolveTerms`,
  // which checks it against the document rather than against this list.
  const terms: TermClaim[] = []
  for (const t of j.terms) {
    if (!t || typeof t !== 'object') continue
    const { term, section } = t as Record<string, unknown>
    if (typeof term !== 'string' || !term.trim()) continue
    if (!Number.isInteger(section)) continue
    const i = section as number
    if (i < 0 || i >= brief.headings.length) continue
    terms.push({ term: term.trim(), section: brief.headings[i].i })
  }

  return {
    kind: j.kind.trim().slice(0, 12),
    kindReason: typeof j.kindReason === 'string' ? j.kindReason.slice(0, 200) : '',
    fold: j.fold,
    capabilities,
    terms,
  }
}
