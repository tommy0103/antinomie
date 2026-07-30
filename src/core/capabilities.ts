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

/**
 * The closed set, as a value.
 *
 * The judge picks from this list rather than naming capabilities freely, which
 * is what keeps a semantic verdict from being able to invent a feature that
 * does not exist. It is also what lets a partial verdict be rejected outright.
 */
export const CAPABILITY_IDS = [
  'fold',
  'progress',
  'sectionMarks',
  'checklist',
  'facets',
  'glossary',
  'crossrefs',
] as const satisfies readonly CapabilityId[]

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
    label: '大纲即文档',
    // Folding harms prose: a continuous argument split into N drawers means
    // asking the reader to click N times to read something meant to flow.
    decide: ({ shape, structure }) =>
      shape.kind === 'reference'
        ? { on: true, reason: `${structure.sections.length} 节的参考型文档，折叠后一屏可选` }
        : { on: false, reason: '论证型文档，折叠会打断论证' },
  },
  {
    id: 'progress',
    label: '读到哪了',
    // Long documents are always read across sittings; "where was I" always holds
    decide: ({ structure }) => ({
      on: structure.sections.length >= 4,
      reason:
        structure.sections.length >= 4
          ? `${Math.round(structure.stats.readingMinutes)} 分钟的文档，需要跨多次阅读`
          : '节数太少，不需要记位置',
    }),
  },
  {
    id: 'sectionMarks',
    label: '每节三态标记',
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
        ? { on: true, reason: '参考型文档的节是一件件要处理的事，标记有意义' }
        : { on: false, reason: '论证不是待办，「跳过某一节」讲不通；改为自动记录位置' },
  },
  {
    id: 'checklist',
    label: '条目勾选',
    decide: ({ shape, items, structure }) => {
      // Checking presupposes that the item is a task. Bold list items in a
      // reference list are things to do; the same typography in a design doc is
      // just an emphasised argument, and ticking it off means nothing.
      if (shape.kind !== 'reference') {
        return { on: false, reason: '论证型文档的列表项是论点，不是待办，勾选无意义' }
      }
      const perSection = items.length / Math.max(1, structure.sections.length)
      return perSection >= 1.5
        ? { on: true, reason: `${items.length} 条待办条目，平均每节 ${perSection.toFixed(1)} 条` }
        : { on: false, reason: `只有 ${items.length} 条条目，不足以构成清单` }
    },
  },
  {
    id: 'facets',
    label: '分面重投影',
    decide: ({ facets }) =>
      facets.length > 0
        ? { on: true, reason: `检测到 ${facets.length} 个重复字段：${facets.map((f) => f.label).join('、')}` }
        : { on: false, reason: '没有重复出现的小节字段，无从投影' },
  },
  {
    id: 'glossary',
    label: '术语表',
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
            reason: `${glossary.length} 个自定义术语：${glossary.slice(0, 4).map((t) => t.term).join('、')}${glossary.length > 4 ? '…' : ''}`,
          }
        : { on: false, reason: '文档没有自定义并反复使用的术语' },
  },
  {
    id: 'crossrefs',
    label: '交叉引用',
    decide: ({ crossrefs }) => {
      const n = crossrefs.refs.length
      return n >= 3
        ? { on: true, reason: `${n} 处 §N 引用${crossrefs.dangling.length ? `，其中 ${crossrefs.dangling.length} 处悬空` : ''}` }
        : { on: false, reason: '文档不引用自己' }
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
