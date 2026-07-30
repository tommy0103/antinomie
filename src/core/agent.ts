import { CAPABILITY_IDS, type CapabilityId } from './capabilities'

/**
 * The agent's contract.
 *
 * Nothing in this file computes anything about a document, and that is the
 * point. Four earlier versions of this layer each found a new way to feed the
 * deterministic layer's opinions back into the judgment — a pre-segmented
 * candidate list, then structural statistics in the prompt, then a "capability
 * availability" report, then `detect_facets()` as a callable tool. Pull instead
 * of push does not change what is being handed over: `detectFacets` is not an
 * observation, it is my heuristic about what counts as a repeated field, and an
 * agent that calls it has my heuristic back in its loop wearing a tool's coat.
 *
 * So the split runs along observation versus judgment:
 *
 *   the agent gets    the raw document, and a way to look at parts of it
 *   the agent gives   a verdict, plus the names of what it found
 *   this side does    locating those names, and rendering
 *
 * The deterministic layer is downstream now. It never offers an opinion
 * upstream; it takes the agent's nouns and finds where they are.
 *
 * That inversion dissolves a failure the rules could not fix by adding rules.
 * `§N` never generalised to a document that numbered its gaps `G1`–`G8`, and
 * the patch was a runtime-derived letter-prefix rule. An agent reads the
 * document and reports the notation it actually uses; the decorator is told
 * what to decorate instead of guessing.
 */

/** Line window per read, so a long document costs several turns rather than one huge one */
export const READ_WINDOW = 400
/** Stops a loop that will not converge */
export const MAX_TURNS = 12
/**
 * Wall-clock budget for one investigation, under the deployed function's
 * duration limit with room to return an answer.
 *
 * A turn count alone does not bound this: turns run 5-7 seconds each, so the
 * old ceiling of 24 was two and a half minutes — longer than any plan allows,
 * and being killed mid-flight is indistinguishable to the client from any other
 * failure. The loop stops itself instead, which at least reports why.
 */
export const TIME_BUDGET_MS = 50_000

export interface JudgedCapability {
  id: CapabilityId
  on: boolean
  /** Shown verbatim in the settings panel, so it is written for a reader */
  reason: string
}

/**
 * A term the agent found, named by where it is defined rather than by index.
 *
 * The heading is quoted rather than numbered because an index would mean
 * handing over a parsed heading list, and parsing headings involves deciding
 * that a whole-line bold paragraph counts as one — another judgment. The agent
 * reads the document and quotes what it sees; matching that back to a section
 * is this side's problem.
 */
export interface TermFinding {
  term: string
  /** The heading text under which it is defined, as it appears in the document */
  definedUnder: string
}

export interface Verdict {
  kind: string
  kindReason: string
  fold: 'all' | 'none'
  capabilities: JudgedCapability[]
  terms: TermFinding[]
  /**
   * Field names that repeat across sections, if any. Named by the agent rather
   * than detected, so a document whose repeated fields are not bold — or not
   * shaped the way `detectFacets` expects — is no longer invisible.
   */
  facetFields: string[]
  /**
   * How this document refers to its own sections, as a plain description plus
   * examples (`§4.1`, `见 G5`). The decorator is told the notation instead of
   * carrying a regex that only ever matched the documents it was written for.
   */
  crossrefNotation: { describes: string; examples: string[] } | null
}

export const TOOLS = [
  {
    name: 'read_lines',
    description: `读取文档的一段。行号从 1 开始，一次最多 ${READ_WINDOW} 行。`,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      required: ['from'],
      properties: {
        from: { type: 'integer', description: '起始行号，从 1 开始' },
        to: { type: 'integer', description: `结束行号（含）。省略则读 ${READ_WINDOW} 行` },
      },
    },
  },
  {
    name: 'grep',
    description:
      '在全文里搜正则，返回匹配的行号与整行内容（最多 60 条）。用来确认一个词出现在哪些地方、某种记法是否成立。',
    input_schema: {
      type: 'object',
      additionalProperties: false,
      required: ['pattern'],
      properties: {
        pattern: { type: 'string', description: 'JavaScript 正则，不带斜杠' },
        ignoreCase: { type: 'boolean' },
      },
    },
  },
  {
    name: 'submit_verdict',
    description: '提交判定，结束调查。只在你确认过自己的结论之后调用。',
    input_schema: {
      type: 'object',
      additionalProperties: false,
      required: ['kind', 'kindReason', 'fold', 'capabilities', 'terms', 'facetFields', 'crossrefNotation'],
      properties: {
        kind: { type: 'string', description: '文档形态，2–6 个汉字。不限于预设类别' },
        kindReason: { type: 'string', description: '一句话依据，中文' },
        fold: { type: 'string', enum: ['all', 'none'], description: '打开时是否折叠所有节' },
        capabilities: {
          type: 'array',
          description: '七项全部给出判定，不能遗漏',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'on', 'reason'],
            properties: {
              id: { type: 'string', enum: [...CAPABILITY_IDS] },
              on: { type: 'boolean' },
              reason: { type: 'string', description: '中文一句话，说清凭什么' },
            },
          },
        },
        terms: {
          type: 'array',
          description: '本文自己定义并反复使用的词汇。没有就给空数组',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['term', 'definedUnder'],
            properties: {
              term: { type: 'string', description: '术语本身' },
              definedUnder: { type: 'string', description: '定义处的标题原文，照抄' },
            },
          },
        },
        facetFields: {
          type: 'array',
          description: '各节重复出现的字段名原文。没有就给空数组',
          items: { type: 'string' },
        },
        crossrefNotation: {
          type: ['object', 'null'],
          additionalProperties: false,
          required: ['describes', 'examples'],
          description: '文档引用自身章节的记法。没有这种引用就给 null',
          properties: {
            describes: { type: 'string', description: '一句话描述这套记法' },
            examples: {
              type: 'array',
              items: { type: 'string' },
              description:
                '记号本身，不含前后文。例如 "§4.1"、"G5"，而不是 "见 §4.1" 或 "§7 那条纪律"。给三五个覆盖不同写法的即可',
            },
          },
        },
      },
    },
  },
] as const

export const AGENT_SYSTEM = `你是一个 markdown 阅读器的判官。你不与用户对话、不写正文、不做摘要——你读完一份文档，决定它该用哪些阅读能力来读。

你有 read_lines 和 grep。先把文档读完，不确定的地方自己去查，查完再 submit_verdict。

判定纪律：
- 能力必须为这份文档辩护，不能因为「一般文档都有」就开。条目勾选之所以存在，是因为参考清单里每条都是一件待办；论证型文档里的加粗列表项只是被强调的论点，勾掉它什么也不代表。
- 代价不对称：多开一个不适用的能力，会让读者以为那些列表项是待办事项。**指错地方比不可点更糟。** 拿不准就关掉。
- 术语指「本文自己定义、并在后文反复使用的词汇」。通用词（问题、方案、正文、设计、流程）不是术语，即使反复出现。判据是这个词在本文里有没有被赋予特定含义。**动手查一下它出现在哪些地方再下结论。**
- definedUnder、facetFields、crossrefNotation.examples 都要**照抄原文**，因为后续要靠这些字符串在文档里定位。写错了那一条就会被丢掉。
- reason 直接显示给读者，中文一句话。**不要出现任何数字或数量词**——界面上另有统计，你复述只会有说错的风险；说它意味着什么，不要说它是多少。

七项能力：
- fold「大纲即文档」：打开时折叠所有节，正文是按需展开的抽屉。参考型文档的救星，论证型文档的灾难——把连续论证切成 N 个抽屉，等于要求读者点 N 次去读一段本该一口气读完的东西。
- progress「读到哪了」：记录读到哪一节。文档长到读不完一次时才有意义。
- sectionMarks「每节三态标记」：手动标记已读/跳过。这是待办隐喻，只在「节本身是一件要处理的事」时成立。
- checklist「条目勾选」：把列表项当待办逐条勾选。只在列表项确实是一件件要做/要读的东西时成立。
- facets「分面重投影」：按各节重复出现的字段横向重组全文。需要确实存在这种重复字段，并在 facetFields 里给出字段名原文。
- crossrefs「交叉引用」：文档指向自身章节处做悬停预览、就地展开、返回栈。需要文档确实这样引用自己，并在 crossrefNotation 里说明记法。
- glossary「术语表」：术语处做标记，可跳回定义处。需要确实有自定义术语。`

export function firstMessage(lineCount: number, name: string): string {
  return `文档：${name}，共 ${lineCount} 行。请先读完，再判定。`
}
