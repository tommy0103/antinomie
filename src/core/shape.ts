import type { Facet } from './facets'
import type { DocItem } from './items'
import type { DocumentStructure } from './types'

/**
 * 文档形态识别。
 *
 * 「默认不展开」这条主张对**参考型**文档（清单、书单、cheatsheet——随机访问、
 * 反复回访）是救命的，但对**论证型**文档（设计文档、RFC、长文——顺着读下来才
 * 成立）是伤害：把一条连贯的论证折成 19 个抽屉，等于要求读者点 19 次才能读完
 * 一篇本来该一口气读的东西。
 *
 * 所以默认视图不该是一个固定值，而该由文档自己的形状决定。
 *
 * 判据全部是结构统计，不需要理解语义：毫秒级、确定性、可离线，判错了也只是
 * 默认值不同，用户一键就能改回来。
 */

export type DocumentKind = 'reference' | 'prose'

export interface DocumentShape {
  kind: DocumentKind
  /** 供设置面板显示，也便于调试判错的情况 */
  reasons: string[]
  /** 这个形态下建议的默认折叠粒度 */
  foldMode: 'all' | 'none'
}

export interface ShapeInput {
  structure: DocumentStructure
  facets: Facet[]
  items: DocItem[]
}

export function detectShape({ structure, facets, items }: ShapeInput): DocumentShape {
  const sections = structure.sections
  const reasons: string[] = []

  // 节太少时谈不上「形态」，按论证型处理——反正折叠也省不下什么
  if (sections.length < 5) {
    return { kind: 'prose', reasons: ['节数太少，不折叠'], foldMode: 'none' }
  }

  const itemsPerSection = items.length / sections.length
  const minutes = sections.map((s) => s.stats.readingMinutes)
  const avgMinutes = minutes.reduce((a, b) => a + b, 0) / sections.length
  const codePerSection =
    sections.reduce((sum, s) => sum + s.stats.codeBlocks, 0) / sections.length

  let score = 0

  // 最强的信号：存在重复 schema。这本身就说明文档是一张伪装成散文的表。
  if (facets.length >= 2) {
    score += 2
    reasons.push(`检测到 ${facets.length} 个重复字段`)
  } else if (facets.length === 1) {
    score += 1
    reasons.push('检测到 1 个重复字段')
  }

  // 条目密集：每节平均两条以上加粗开头的列表项，像清单而不像论述
  if (itemsPerSection >= 2) {
    score += 1
    reasons.push(`每节平均 ${itemsPerSection.toFixed(1)} 条条目`)
  }

  // 节短而多：参考书的典型形状。
  //
  // 但这条单独用是危险的——一份短的设计文档同样是「节多且短」。参考型的本质
  // 信号是**重复性与可枚举性**，节数长短只是弱代理，因此这里要求它必须与条目
  // 密度同时成立才计分。
  if (sections.length >= 10 && avgMinutes <= 2 && itemsPerSection >= 1) {
    score += 1
    reasons.push(`${sections.length} 节，平均每节 ${avgMinutes.toFixed(1)} 分钟`)
  }

  // 代码密集：更像设计文档 / 规范，顺着读的成分高
  if (codePerSection >= 0.5) {
    score -= 1
    reasons.push(`每节平均 ${codePerSection.toFixed(1)} 个代码块`)
  }

  // 节长：论述型的特征
  if (avgMinutes >= 3) {
    score -= 1
    reasons.push(`平均每节 ${avgMinutes.toFixed(1)} 分钟，偏长`)
  }

  const kind: DocumentKind = score >= 2 ? 'reference' : 'prose'
  if (!reasons.length) reasons.push('无明显特征')

  return {
    kind,
    reasons,
    // 参考型：大纲即文档。论证型：全部展开——绝不对着要读论证的人藏内容，
    // 此时本产品的价值退回到排版、大纲、进度与检索，那仍然是真实的价值。
    foldMode: kind === 'reference' ? 'all' : 'none',
  }
}

export function describeKind(kind: DocumentKind): string {
  return kind === 'reference' ? '参考型' : '论证型'
}
