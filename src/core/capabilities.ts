import type { CrossRefGraph } from './crossrefs'
import type { Facet } from './facets'
import type { GlossaryTerm } from './glossary'
import type { DocItem } from './items'
import type { DocumentShape } from './shape'
import type { DocumentStructure } from './types'

/**
 * Capability set: which features this document should turn on.
 *
 * This module exists because of one concrete design mistake. Item checking was
 * built for the reference-list scenario — there, every bold list item is a task,
 * and ticking it off means something. It was then **carried over verbatim** to
 * design documents, where the same typography is just an emphasised argument and
 * ticking it off means nothing at all.
 *
 * Carry-over happens by default; justification does not. So there needs to be
 * one place that forces the question:
 * **on what grounds does this capability hold for this scenario?**
 *
 * Every capability declares its own applicability and reasoning. When it does
 * not apply it disappears entirely — not greyed out, not buried in a submenu;
 * simply absent from the UI. A superfluous feature is not merely useless, it
 * takes up attention.
 */

export type CapabilityId =
  | 'progress'
  | 'sectionMarks'
  | 'fold'
  | 'checklist'
  | 'facets'
  | 'crossrefs'
  | 'glossary'

export interface CapabilityContext {
  structure: DocumentStructure
  shape: DocumentShape
  facets: Facet[]
  items: DocItem[]
  crossrefs: CrossRefGraph
  glossary: GlossaryTerm[]
}

export interface Capability {
  id: CapabilityId
  label: string
  decide: (ctx: CapabilityContext) => { on: boolean; reason: string }
}

export const CAPABILITIES: Capability[] = [
  {
    id: 'fold',
    label: 'Outline as document',
    // Folding harms prose: a continuous argument split into N drawers means
    // asking the reader to click N times to read something meant to flow.
    decide: ({ shape, structure }) =>
      shape.kind === 'reference'
        ? { on: true, reason: `Reference document with ${structure.sections.length} sections; collapsed it fits on one screen` }
        : { on: false, reason: 'Prose document — folding would interrupt the argument' },
  },
  {
    id: 'progress',
    label: 'Reading position',
    // Long documents are always read across sittings; "where was I" always holds
    decide: ({ structure }) => ({
      on: structure.sections.length >= 4,
      reason:
        structure.sections.length >= 4
          ? `${Math.round(structure.stats.readingMinutes)}-minute document, read across sittings`
          : 'Too few sections to be worth remembering a position',
    }),
  },
  {
    id: 'sectionMarks',
    label: 'Per-section marks',
    /*
     * Marking "read / skipped" by hand is a to-do metaphor. It only holds when
     * the item itself is a task.
     *
     * In a bibliography, "§1 read" means that one is done. Clear enough.
     * In a design doc, what would "§1.2 The real cause — skipped" mean? An
     * argument is not a to-do list: you do not skip a step of reasoning, you
     * either followed it or you did not.
     *
     * So prose documents only track position automatically; no manual ticking.
     */
    decide: ({ shape }) =>
      shape.kind === 'reference'
        ? { on: true, reason: 'Sections of a reference document are things to work through; marking them means something' }
        : { on: false, reason: 'An argument is not a to-do list — "skip this section" does not parse. Position is tracked automatically instead' },
  },
  {
    id: 'checklist',
    label: 'Item checklist',
    decide: ({ shape, items, structure }) => {
      // Checking presupposes that the item is a task. Bold list items in a
      // reference list are things to do; the same typography in a design doc is
      // just an emphasised argument, and ticking it off means nothing.
      if (shape.kind !== 'reference') {
        return { on: false, reason: 'List items in a prose document are arguments, not tasks — checking them is meaningless' }
      }
      const perSection = items.length / Math.max(1, structure.sections.length)
      return perSection >= 1.5
        ? { on: true, reason: `${items.length} actionable items, ${perSection.toFixed(1)} per section on average` }
        : { on: false, reason: `Only ${items.length} items — not enough to be a list` }
    },
  },
  {
    id: 'facets',
    label: 'Facet re-projection',
    decide: ({ facets }) =>
      facets.length > 0
        ? { on: true, reason: `${facets.length} repeated fields detected: ${facets.map((f) => f.label).join(', ')}` }
        : { on: false, reason: 'No repeated sub-section fields to project along' },
  },
  {
    id: 'glossary',
    label: 'Glossary',
    /*
     * A term is an **implicit reference**: the document defines a vocabulary and
     * then assumes you still remember it dozens of sections later. Harder than
     * an explicit §N, because you are not even sure the word was ever defined.
     * Only holds when the document actually has definitional headings — without
     * a definition site there is nowhere to point.
     */
    decide: ({ glossary }) =>
      glossary.length >= 3
        ? {
            on: true,
            reason: `${glossary.length} defined terms: ${glossary.slice(0, 4).map((t) => t.term).join(', ')}${glossary.length > 4 ? '…' : ''}`,
          }
        : { on: false, reason: 'No terms defined and reused by this document' },
  },
  {
    id: 'crossrefs',
    label: 'Cross-references',
    decide: ({ crossrefs }) => {
      const n = crossrefs.refs.length
      return n >= 3
        ? { on: true, reason: `${n} internal references${crossrefs.dangling.length ? `, ${crossrefs.dangling.length} dangling` : ''}` }
        : { on: false, reason: 'This document does not reference itself' }
    },
  },
]

export interface CapabilityVerdict {
  id: CapabilityId
  label: string
  on: boolean
  reason: string
}

export function decideCapabilities(ctx: CapabilityContext): CapabilityVerdict[] {
  return CAPABILITIES.map((c) => {
    const { on, reason } = c.decide(ctx)
    return { id: c.id, label: c.label, on, reason }
  })
}

export function isOn(verdicts: CapabilityVerdict[], id: CapabilityId): boolean {
  return verdicts.find((v) => v.id === id)?.on ?? false
}
