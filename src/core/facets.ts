import type { DocumentStructure, Section } from './types'

/**
 * Repeated-schema detection.
 *
 * The observation: long agent-generated documents are produced from a template,
 * so the sub-headings inside each major section repeat heavily. In the bundled
 * sample, 14 of 19 sections carry the same three fields. Which means a document
 * of this kind is prose on the surface and a table underneath — sections are
 * rows, and the repeated fields are columns.
 *
 * Once those columns are identified the document can be re-projected along one
 * of them: read only "what to take away" across the whole document, get the
 * conclusions in ten minutes, then decide which sections deserve a close read.
 *
 * No semantic understanding is needed. Plain string frequency counting:
 * millisecond-fast, deterministic, offline.
 */

export interface Facet {
  /** Normalised key */
  key: string
  /** Display label: the most frequent original spelling */
  label: string
  /** How many top-level sections contain this field */
  count: number
  /** Coverage = count / number of top-level sections */
  coverage: number
}

export interface FacetSlice {
  section: Section
  child: Section
}

/** Minimum occurrences before something counts as a schema field */
const MIN_COUNT = 3
/** Below this coverage it is not shown: three coincidental repeats are not a column */
const MIN_COVERAGE = 0.25

function normalizeKey(title: string): string {
  return title
    .trim()
    .replace(/[：:]\s*$/, '')
    // Drop a trailing parenthetical: "Engineering (read first)" and "Engineering" are one column
    .replace(/[（(【[][^）)】\]]*[）)】\]]\s*$/, '')
    .trim()
    .toLowerCase()
}

export function detectFacets(structure: DocumentStructure): Facet[] {
  const total = structure.sections.length
  if (total < MIN_COUNT) return []

  const buckets = new Map<string, { count: number; labels: Map<string, number> }>()

  for (const section of structure.sections) {
    // Direct children only: a schema field is a section's internal structure,
    // not a coincidental name match at arbitrary depth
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

/** Slice one field out of every section, for the facet view */
export function sliceByFacet(structure: DocumentStructure, key: string): FacetSlice[] {
  const slices: FacetSlice[] = []
  for (const section of structure.sections) {
    const child = section.children.find((c) => normalizeKey(c.title) === key)
    if (child) slices.push({ section, child })
  }
  return slices
}

/** Sections lacking this field. The facet view must name them, or "I saw it all" is an illusion. */
export function sectionsMissingFacet(structure: DocumentStructure, key: string): Section[] {
  return structure.sections.filter(
    (section) => !section.children.some((c) => normalizeKey(c.title) === key),
  )
}
