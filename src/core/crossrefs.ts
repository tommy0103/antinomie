import { hashString } from './ids'
import type { DocumentStructure, Section } from './types'

/**
 * 交叉引用图。
 *
 * 设计文档与参考清单最大的结构差别在这里：它**不停地引用自己**。
 * 本项目用来验证的那份设计文档有 29 处 `§N` 引用，其中 §3 被引 7 次、
 * §4.1 被引 6 次。
 *
 * 这类引用在纸上只能靠记或者靠翻。靠翻的代价是丢失阅读位置——而"读着读着
 * 得回头重读"这个症状，在这类文档里很可能根本不是注意力涣散，是被引用逼的：
 * 你是**主动**翻回去的，然后回不来。
 *
 * 所以这一层的目标不是限制视野，而是让人**不必离开当前位置**：就地预览、
 * 跳转带返回、被引用的节知道谁在引它。
 *
 * 附带产出一个作者会在意的东西：**悬空引用**。指向不存在的编号说明文档在
 * 重构时漏改了，这是只有把引用图建出来才看得见的缺陷。
 *
 * ## 两套记法
 *
 * 只认 `§N` 是不够的。实测第二份设计文档同时用了两种：
 *
 *     §9 · §12          数字编号，必须带 § 前缀
 *     G3 · 见 G5 · G7   字母+数字标签，通常不带前缀
 *
 * 21 处引用里 G 系列占了一半。两者的差别不在写法偏好，而在**歧义度**：
 * 裸的「3」在正文里到处都是，所以数字编号必须靠 `§` 自标记；而 `G3` 这种
 * 字母+数字的标签本身就足够特异——只要这份文档确实在用 G 系列给小节编号，
 * 正文里出现的 `G3` 就几乎不可能是别的东西。
 *
 * 所以裸标签只在**该文档确实使用了这个字母前缀**时才参与匹配。前缀集合是从
 * 标题里现算出来的，不是写死的，因此 A1/B2/附录 之类的编号体系同样成立。
 */

export interface CrossRef {
  id: string
  /** 原文写法，如 `§4.1` */
  raw: string
  /** 归一化后的目标编号，如 `4.1` */
  target: string
  line: number
  /** 引用出现在哪一节 */
  fromSectionId: string | null
  fromSectionTitle: string
  /** 解析到的目标节；解析不到即为悬空引用 */
  toSectionId: string | null
  /** 引用所在行的上下文，供预览卡片显示 */
  context: string
}

export interface CrossRefGraph {
  refs: CrossRef[]
  /** sectionId → 引用它的那些 ref */
  backlinks: Map<string, CrossRef[]>
  /** 指向不存在编号的引用 */
  dangling: CrossRef[]
  /** 编号 → 节，供 UI 解析点击目标 */
  byNumber: Map<string, Section>
  /**
   * 已认定为引用的原文写法（`§4.1`、`G3`）。
   *
   * UI 只装饰这个集合里的 token，不自己再推一遍规则——之前就是因为两边各判各的，
   * 出现过「图里 23 处、页面上 18 处」这种对不上的情况。规则只有一份，在这里。
   */
  tokens: string[]
}

const REF_RE = /§\s*(\d+(?:\.\d+)*)/g
/**
 * 围栏内只认跟在指示词后面的引用。
 *
 * 代码块里的 `§N` 有两种，必须分开：
 *   - `# 历史实例（见 §9）`      → 指本文档的章节，是真引用
 *   - `§3 请在报到时提交以下资料` → 指**被生成的那封信**的章节，是假引用
 *
 * 后者危险得多：`§3` 会被解析到本文档的「3. 两层架构」，点过去是完全错误的
 * 地方。一个跳错地方的引用比一个不可点的引用糟得多，所以这条规则刻意做窄：
 * 宁可漏掉几个真引用，也不制造一个假的。
 */
const CUE_BEFORE_REF_RE = /(?:见|参见|详见|参考|cf\.)\s*[（(]?\s*$/
/**
 * 行内代码里的 `§N` 不是引用，是引述。
 *
 * 样例文档里有一行写作 `§4.1 / §4.2 拆成两张表`——整个短语被反引号括起来，
 * 作者是在**引用一个说法**，不是在指路。把它算成引用会有两个后果：引用总数虚高，
 * 以及 §4.2 被报成悬空引用（而它根本不是一处引用）。
 *
 * 掩码时用等长空格替换，索引才不会错位。
 */
function maskInlineCode(line: string): string {
  return line.replace(/`[^`]*`/g, (m) => ' '.repeat(m.length))
}

const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})/
const FENCE_CLOSE_RE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/

/**
 * 从标题里取出前导编号。
 *   `5.3 槽声明——只说依赖谁` → `5.3`
 *   `G3 raw locator`        → `G3`
 * 取不到返回 null（这份文档没给小节编号，交叉引用也就无从解析）。
 */
export function sectionNumber(title: string): string | null {
  const m = title.match(/^\s*([A-Za-z]?\d+(?:\.\d+)*)[.、．]?(?:\s+|$)/)
  return m ? m[1] : null
}

/** 文档用到的字母前缀（`G3` → `G`）。裸标签只在这些前缀下才被当作引用。 */
function labelPrefixes(byNumber: Map<string, Section>): string[] {
  const set = new Set<string>()
  for (const key of byNumber.keys()) {
    const m = key.match(/^([A-Za-z])\d/)
    if (m) set.add(m[1])
  }
  return [...set]
}

function contextOf(line: string): string {
  return line
    .replace(/^[\s>*+-]*(?:\d+[.)])?\s*/, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]*)\*\*/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

export function buildCrossRefs(structure: DocumentStructure): CrossRefGraph {
  // 编号 → 节。同一编号重复出现时以先出现的为准。
  const byNumber = new Map<string, Section>()
  for (const s of structure.flat) {
    const n = sectionNumber(s.title)
    if (n && !byNumber.has(n)) byNumber.set(n, s)
  }

  const prefixes = labelPrefixes(byNumber)
  const bareLabelRe = prefixes.length
    ? new RegExp(`(?<![A-Za-z0-9_])([${prefixes.join('')}]\\d+(?:\\.\\d+)*)(?![A-Za-z0-9_])`, 'g')
    : null

  const refs: CrossRef[] = []
  let fence: string | null = null

  structure.lines.forEach((line, index) => {
    let inFence = false
    if (fence !== null) {
      const close = line.match(FENCE_CLOSE_RE)
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length) {
        fence = null
        return
      }
      inFence = true
    } else {
      const open = line.match(FENCE_OPEN_RE)
      if (open) {
        fence = open[1]
        return
      }
    }

    const scannable = inFence ? line : maskInlineCode(line)
    const explicit = [...scannable.matchAll(REF_RE)].filter(
      (m) => !inFence || CUE_BEFORE_REF_RE.test(line.slice(0, m.index)),
    )
    // 裸标签：只匹配本文档确实在用的字母前缀，未知前缀一律不认
    const bare = bareLabelRe
      ? [...scannable.matchAll(bareLabelRe)].filter(
          (m) => !inFence || CUE_BEFORE_REF_RE.test(line.slice(0, m.index)),
        )
      : []
    const found = [...explicit, ...bare].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    if (!found.length) return

    // 引用所在的节：flat 是深度优先，最后一个包含该行的就是最深的那个
    let from: Section | null = null
    for (const s of structure.flat) {
      if (index >= s.startLine && index < s.endLine) from = s
    }
    const context = contextOf(line)

    for (const m of found) {
      const target = m[1]
      const to = byNumber.get(target) ?? null
      refs.push({
        id: `r${hashString(`${target}:${index}:${m.index}`)}`,
        raw: m[0].replace(/\s+/, ''),
        target,
        line: index,
        fromSectionId: from?.id ?? null,
        fromSectionTitle: from?.title ?? '（引言）',
        toSectionId: to?.id ?? null,
        context,
      })
    }
  })

  const backlinks = new Map<string, CrossRef[]>()
  for (const ref of refs) {
    if (!ref.toSectionId) continue
    const list = backlinks.get(ref.toSectionId)
    if (list) list.push(ref)
    else backlinks.set(ref.toSectionId, [ref])
  }

  return {
    refs,
    backlinks,
    dangling: refs.filter((r) => !r.toSectionId),
    byNumber,
    tokens: [...new Set(refs.map((r) => r.raw))],
  }
}

/** 被引用最多的节，用于「这份文档的枢纽在哪」 */
export function hubs(graph: CrossRefGraph, limit = 5): Array<{ sectionId: string; count: number }> {
  return [...graph.backlinks.entries()]
    .map(([sectionId, list]) => ({ sectionId, count: list.length }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}
