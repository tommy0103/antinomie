/**
 * 结构层的共享类型。
 *
 * 这一层刻意不依赖 Vue，也不依赖 markstream —— 它是产品的核心资产，
 * 必须能独立于渲染器演化，也必须能被单独测试。
 */

export interface SectionMarks {
  /** 标题里 ★ 的个数，用于视觉分级 */
  stars: number
  /** ★ 之后的短限定语，如「最高优先」「最贴近的当代先例」 */
  note: string | null
  /** 标题里出现「选读」「可选」「按需」等弱化词 */
  optional: boolean
}

export interface SectionStats {
  /** 去掉代码块之后的中日韩字符数 */
  cjkChars: number
  /** 去掉代码块之后的西文词数 */
  latinWords: number
  /** 估算阅读时长（分钟，浮点） */
  readingMinutes: number
  links: number
  codeBlocks: number
  tables: number
  images: number
  listItems: number
}

export interface Section {
  id: string
  /** 1..6。伪标题取「最近的真实标题层级 + 1」 */
  level: number
  /** 用于显示的标题（已剥离 ★ 及其后的限定语） */
  title: string
  /** 原始标题文本 */
  rawTitle: string
  marks: SectionMarks
  /** 由整行加粗的段落识别出来的伪标题（agent 产出高频形态） */
  isPseudo: boolean
  /** 本节自己的正文，不含标题行、不含子节 */
  body: string
  /** 本节整棵子树的原文，不含自己的标题行 */
  content: string
  children: Section[]
  /** 祖先标题 + 自身标题，用于生成稳定 id */
  path: string[]
  /** 标题行的 0-based 行号 */
  startLine: number
  /** 整棵子树的结束行号（不含） */
  endLine: number
  /** 整棵子树的统计 */
  stats: SectionStats
}

export interface DocumentStructure {
  /** 文档标题：当且仅当全文只有一个 H1 且它是第一个标题时成立 */
  title: string | null
  frontmatter: string | null
  /** 第一个标题之前的引言部分 */
  lead: string
  /** 顶层节。若存在文档标题，则为它的子节 */
  sections: Section[]
  /** 深度优先展平，便于键盘导航与全局查找 */
  flat: Section[]
  raw: string
  lines: string[]
  stats: SectionStats
}
