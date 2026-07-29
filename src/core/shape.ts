import type { Facet } from './facets'
import type { DocItem } from './items'
import type { DocumentStructure } from './types'

/**
 * Document shape detection.
 *
 * "Collapsed by default" is a lifesaver for **reference** documents (lists,
 * bibliographies, cheatsheets — random access, revisited often) and actively
 * harmful for **prose** documents (design docs, RFCs, essays — they only work
 * read straight through). Folding a continuous argument into 19 drawers means
 * asking the reader to click 19 times to read something meant to be read in
 * one go.
 *
 * So the default view should not be a fixed value; it should follow the shape
 * of the document itself.
 *
 * Every criterion is a structural statistic — no semantic understanding needed:
 * millisecond-fast, deterministic, offline. And a misjudgement only changes a
 * default, which the user can flip back in one click.
 */

export type DocumentKind = 'reference' | 'prose'

export interface DocumentShape {
  kind: DocumentKind
  /** Shown in the settings panel; also makes misjudgements debuggable */
  reasons: string[]
  /** Fold granularity suggested for this shape */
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

  // Too few sections to have a shape. Treat as prose: folding would save nothing anyway
  if (sections.length < 5) {
    return { kind: 'prose', reasons: ['Too few sections to fold'], foldMode: 'none' }
  }

  const itemsPerSection = items.length / sections.length
  const minutes = sections.map((s) => s.stats.readingMinutes)
  const avgMinutes = minutes.reduce((a, b) => a + b, 0) / sections.length
  const codePerSection =
    sections.reduce((sum, s) => sum + s.stats.codeBlocks, 0) / sections.length

  let score = 0

  // The strongest signal: a repeated schema. That alone says the document is a
  // table disguised as prose.
  if (facets.length >= 2) {
    score += 2
    reasons.push(`${facets.length} repeated fields detected`)
  } else if (facets.length === 1) {
    score += 1
    reasons.push('1 repeated field detected')
  }

  // Item-dense: two or more bold-led list items per section on average.
  // Reads like a checklist, not an argument.
  if (itemsPerSection >= 2) {
    score += 1
    reasons.push(`${itemsPerSection.toFixed(1)} items per section on average`)
  }

  // Many short sections: the classic reference shape.
  //
  // Dangerous on its own though — a short design doc is also "many short
  // sections". The essential signal for a reference document is **repetition
  // and enumerability**; section length is only a weak proxy. So this only
  // scores when it coincides with item density.
  if (sections.length >= 10 && avgMinutes <= 2 && itemsPerSection >= 1) {
    score += 1
    reasons.push(`${sections.length} sections, ${avgMinutes.toFixed(1)} min each on average`)
  }

  // Code-dense: reads more like a design doc or spec, meant to be followed through
  if (codePerSection >= 0.5) {
    score -= 1
    reasons.push(`${codePerSection.toFixed(1)} code blocks per section on average`)
  }

  // Long sections: characteristic of prose
  if (avgMinutes >= 3) {
    score -= 1
    reasons.push(`${avgMinutes.toFixed(1)} min per section on average — long`)
  }

  const kind: DocumentKind = score >= 2 ? 'reference' : 'prose'
  if (!reasons.length) reasons.push('no distinctive signals')

  return {
    kind,
    reasons,
    // Reference: outline-as-document. Prose: fully expanded — never hide content
    // from someone trying to follow an argument. In that case the product falls
    // back to typography, outline, progress and search, which is still real value.
    foldMode: kind === 'reference' ? 'all' : 'none',
  }
}

export function describeKind(kind: DocumentKind): string {
  return kind === 'reference' ? 'reference' : 'prose'
}
