import type { DocumentStructure, Section } from './types'

/**
 * 重复 schema 检测。
 *
 * 观察：agent 生成的长文档是按模板产出的，因此各个大节的内部小标题高度重复
 * （本项目样例里，14 个大节中有 10 个以上都带着「为什么和你有关 / 读什么 /
 * 带走什么」这三段）。这意味着这类文档表面是散文，实质是一张表——
 * 行是大节，列是这些重复出现的字段。
 *
 * 一旦识别出这些「列」，就可以把文档按列重新投影：只看全文的「带走什么」，
 * 十分钟拿到全文的结论，再决定回头精读哪几节。
 *
 * 这里不需要任何语义理解，纯字符串频次统计即可，毫秒级、确定性、可离线。
 */

export interface Facet {
  /** 归一化后的键 */
  key: string
  /** 显示用标签，取出现次数最多的那个原始写法 */
  label: string
  /** 有多少个顶层节包含这个字段 */
  count: number
  /** 覆盖率 = count / 顶层节总数 */
  coverage: number
}

export interface FacetSlice {
  section: Section
  child: Section
}

/** 判定为 schema 字段所需的最低出现次数 */
const MIN_COUNT = 3
/** 低于这个覆盖率的字段不展示——偶然重复三次不构成一张「列」 */
const MIN_COVERAGE = 0.25

function normalizeKey(title: string): string {
  return title
    .trim()
    .replace(/[：:]\s*$/, '')
    // 去掉尾部的括注：「工程侧（先读，能立刻用）」与「工程侧」应当归为一列
    .replace(/[（(【[][^）)】\]]*[）)】\]]\s*$/, '')
    .trim()
    .toLowerCase()
}

export function detectFacets(structure: DocumentStructure): Facet[] {
  const total = structure.sections.length
  if (total < MIN_COUNT) return []

  const buckets = new Map<string, { count: number; labels: Map<string, number> }>()

  for (const section of structure.sections) {
    // 只看直接子节：schema 字段是「大节的内部结构」，不是任意深度的巧合重名
    const seenInSection = new Set<string>()
    for (const child of section.children) {
      const key = normalizeKey(child.title)
      if (!key || seenInSection.has(key)) continue
      seenInSection.add(key)

      let bucket = buckets.get(key)
      if (!bucket) {
        bucket = { count: 0, labels: new Map() }
        buckets.set(key, bucket)
      }
      bucket.count++
      bucket.labels.set(child.title, (bucket.labels.get(child.title) ?? 0) + 1)
    }
  }

  const facets: Facet[] = []
  for (const [key, bucket] of buckets) {
    const coverage = bucket.count / total
    if (bucket.count < MIN_COUNT || coverage < MIN_COVERAGE) continue
    const label = [...bucket.labels.entries()].sort((a, b) => b[1] - a[1])[0][0]
    facets.push({ key, label, count: bucket.count, coverage })
  }

  return facets.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

/** 取出某个字段在全文各节里的切片，用于分面视图 */
export function sliceByFacet(structure: DocumentStructure, key: string): FacetSlice[] {
  const slices: FacetSlice[] = []
  for (const section of structure.sections) {
    const child = section.children.find((c) => normalizeKey(c.title) === key)
    if (child) slices.push({ section, child })
  }
  return slices
}

/** 缺这个字段的节。分面视图必须把它们说出来，否则「看全了」是个错觉。 */
export function sectionsMissingFacet(structure: DocumentStructure, key: string): Section[] {
  return structure.sections.filter(
    (section) => !section.children.some((c) => normalizeKey(c.title) === key),
  )
}
