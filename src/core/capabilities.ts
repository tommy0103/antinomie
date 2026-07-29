import type { CrossRefGraph } from './crossrefs'
import type { Facet } from './facets'
import type { GlossaryTerm } from './glossary'
import type { DocItem } from './items'
import type { DocumentShape } from './shape'
import type { DocumentStructure } from './types'

/**
 * 能力集：这份文档该开哪些功能。
 *
 * 这个模块存在的理由是一个具体的设计错误：条目勾选是为「参考清单」做的——
 * 那种文档里每条加粗列表项都是一件待办，勾掉它有意义。但它被**原样沿用**到了
 * 设计文档上，而设计文档里的加粗列表项只是被强调的论点，勾掉它什么也不代表。
 *
 * 沿用是默认发生的，论证不是。所以需要一个地方强制回答：
 * **对这个场景，这个能力凭什么成立？**
 *
 * 每个能力自己声明适用条件与理由，不适用时整个消失——不是灰掉、不是藏进二级菜单，
 * 而是界面上根本没有这个东西。多余的功能不只是没用，它还在占注意力。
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
    label: '大纲即文档',
    // 折叠对论证型是伤害：一条连贯的论证被折成 N 个抽屉，
    // 等于要求读者点 N 次才能读完一篇本该一口气读的东西。
    decide: ({ shape, structure }) =>
      shape.kind === 'reference'
        ? { on: true, reason: `${structure.sections.length} 节的参考型文档，折叠后一屏可选` }
        : { on: false, reason: '论证型文档，折叠会打断论证' },
  },
  {
    id: 'progress',
    label: '读到哪了',
    // 长文档都会跨多次阅读，「上次读到哪」始终成立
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
     * 手动标记「已读 / 跳过」是个待办隐喻，只在条目本身是待办时成立。
     *
     * 书单里标「§一 已读」= 这件事办完了，清楚。
     * 设计文档里标「§1.2 真正的病根 跳过」是什么意思？论证不是待办清单——
     * 你不会「跳过」一段论证，你要么跟上了，要么没跟上。
     *
     * 所以论证型文档只要自动记录读到哪，不要手动打勾。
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
      // 勾选的前提是「条目是待办」。参考清单里的加粗列表项是一件件要做的事；
      // 设计文档里的同类排版只是被强调的论点，勾掉它什么也不代表。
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
     * 术语是**隐式引用**：文档定义了一套词，然后假定你几十节之后还记得。
     * 比 §N 更耗人，因为你甚至不确定这个词是不是被定义过。
     * 只在文档确实有「定义式标题」时成立——没有定义处就没有可指的地方。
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
