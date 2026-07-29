import type { DocumentStructure, Section } from './types'

/**
 * 术语表：文档自己定义、然后在几十节之后反复使用的那些词。
 *
 * 设计文档的一个固有困难：它先建立一套词汇（props / registry / override /
 * fact 图 / depends_on），再用这套词汇论证。读到第 10 节看见「override」，
 * 得记得它在 §5.6 被定义过——记不得就只能翻回去，翻回去就丢位置。
 *
 * 这和交叉引用是**同一个需求的两种触发方式**：
 *   - `§5.6` 是显式的，作者明确在指路
 *   - `override` 是隐式的，作者假定你还记得
 *
 * 隐式的那种更耗人，因为你甚至不确定这个词是不是被定义过。
 *
 * 关键观察是：**这些词的定义处就写在章节标题里**（`5.6 override——新 case
 * 是追加`）。所以术语和 §N 能解析到同一种东西——一个 Section——从而复用同一套
 * 悬停预览与返回栈。
 *
 * 但「标题里含这个词」这条太松：子条目里的**使用**会被当成**定义**。实测在样例
 * 设计文档上 12 个里错 7 个，比如
 *
 *     step  → 「11.2 提取程序对所有 step 是同一个」   ← 这是在用，不是在定义
 *     diff  → 「b. 规则变更…不给 YAML diff」        ← 同上
 *
 * 真正区分定义处的是**标题的形状**：`registry——每张都很小`、`props：四分类`、
 * `ESCAPE：出稿，但锁定`——术语在最前，后面跟一个分隔符，或者术语本身就是整个标题。
 * 这是「定义式标题」的通用写法。
 *
 * 判据刻意做窄，理由和交叉引用一样：一个指错地方的术语比一个不可点的词糟得多。
 * 代价是漏掉像「6.1 唯一的新机制：fact 图」这种术语不在开头的定义——可以接受。
 */

export interface GlossaryTerm {
  term: string
  /** 定义它的那一节：标题里含这个词的那个 */
  section: Section
  /** 全文出现次数（不含定义节自己的标题） */
  count: number
}

/** 太短的标识符（id、fn、on）误伤风险高，不收 */
const MIN_TERM_LENGTH = 4
/** 出现次数不够就说明它不是这份文档的通用词汇，只是某一节的局部说法 */
const MIN_OCCURRENCES = 3

/**
 * 一批在技术文档里到处都是、但几乎不会是「本文档定义的术语」的词。
 * 收进来只会让正文被划得到处都是下划线。
 */
const STOPWORDS = new Set([
  'case', 'test', 'code', 'data', 'true', 'false', 'null', 'this', 'that',
  'with', 'from', 'when', 'then', 'else', 'json', 'yaml', 'html', 'http',
  'https', 'markdown', 'agent', 'token', 'prompt', 'model',
])

const IDENTIFIER_RE = /[A-Za-z][A-Za-z0-9_]{2,}/g

/** 标题前的编号：`5.5 ` / `12. ` / `b. ` / `三、` */
const LABEL_RE = /^\s*(?:\d+(?:\.\d+)*|[a-zA-Z]|[一二三四五六七八九十]+)\s*[.、．)）]?\s+/

/**
 * 定义式标题：术语在最前，后面跟分隔符或直接结束。
 *   `registry——每张都很小` / `props：四分类与冷启动` / `fixtures`
 * 而不是：
 *   `提取程序对所有 step 是同一个` / `规则变更…不给 YAML diff`
 */
function definesTerm(title: string, term: string): boolean {
  const rest = title.replace(LABEL_RE, '')
  if (!rest.toLowerCase().startsWith(term.toLowerCase())) return false
  const after = rest.slice(term.length)
  return after === '' || /^\s*(?:——|—|--|：|:|、|，|,|\()/.test(after)
}
const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})/
const FENCE_CLOSE_RE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/

/** 只统计正文里的出现次数：围栏内的代码是示例，不算「使用了这个术语」 */
function proseOf(structure: DocumentStructure): string {
  const out: string[] = []
  let fence: string | null = null
  for (const line of structure.lines) {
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
    out.push(line)
  }
  return out.join('\n')
}

function countWord(haystack: string, word: string): number {
  // 前后不能紧邻标识符字符，避免 `step` 命中 `stepping`
  const re = new RegExp(`(?<![A-Za-z0-9_])${word}(?![A-Za-z0-9_])`, 'gi')
  return (haystack.match(re) ?? []).length
}

export function buildGlossary(structure: DocumentStructure): GlossaryTerm[] {
  const prose = proseOf(structure)
  const found = new Map<string, GlossaryTerm>()

  for (const section of structure.flat) {
    for (const m of section.title.matchAll(IDENTIFIER_RE)) {
      const term = m[0]
      const lower = term.toLowerCase()
      if (term.length < MIN_TERM_LENGTH || STOPWORDS.has(lower)) continue
      // 同一个词在多个标题里出现时，以最先定义的那节为准
      if (found.has(lower)) continue
      // 只认定义式标题：用到这个词的标题不算定义处
      if (!definesTerm(section.title, term)) continue

      // 减掉定义节标题自身的那一次，剩下的才是「被使用」
      const count = countWord(prose, term) - countWord(section.title, term)
      if (count < MIN_OCCURRENCES) continue

      found.set(lower, { term, section, count })
    }
  }

  return [...found.values()].sort((a, b) => b.count - a.count)
}

/** 供装饰器用：小写词 → 术语 */
export function glossaryIndex(terms: GlossaryTerm[]): Map<string, GlossaryTerm> {
  return new Map(terms.map((t) => [t.term.toLowerCase(), t]))
}
