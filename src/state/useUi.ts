import { ref } from 'vue'
import type { Section } from '../core/types'
import { isCollapsed } from './useReadState'

/**
 * 界面级的临时状态：键盘光标、浮层开关、当前分面。
 * 这些都不需要持久化——它们描述的是「此刻在看什么」，不是「读到哪了」。
 */

/** 键盘导航的当前节 */
export const cursorId = ref<string | null>(null)
/** 滚动位置对应的节，用于大纲跟随高亮 */
export const visibleId = ref<string | null>(null)

/**
 * 专注模式：一次只渲染一节。
 *
 * 这不是「把周围变灰」的那种专注模式。走神最大的成因之一是视野里同时存在太多
 * 内容——余光里的文字始终在跟正文抢注意力，而滚动条永远看不到头。
 *
 * 一次只渲染一节，把一篇「无限长的文档」变成 19 个有明确终点的小任务：
 * 每一节都看得见开头和结尾，读完有一个动作（标记已读）、有一个结果（进入下一节）。
 * 这是把「滚动」换成了「循环」。
 */
export const focusMode = ref(false)

export const searchOpen = ref(false)
export const searchQuery = ref('')
export const helpOpen = ref(false)
export const settingsOpen = ref(false)

/** 当前分面的 key；null 表示常规视图 */
export const activeFacet = ref<string | null>(null)

/** 搜索命中要高亮的词，供正文渲染后打标 */
export const highlightTerm = ref('')

/**
 * 可被键盘走到的节序列：顶层节，加上已展开节的子节。
 * 折叠着的节其内部不可达——这与视觉上看到的完全一致。
 */
export function navigableSections(sections: Section[]): Section[] {
  const out: Section[] = []
  const walk = (list: Section[]) => {
    for (const s of list) {
      out.push(s)
      if (!isCollapsed(s.id) && s.children.length) walk(s.children)
    }
  }
  walk(sections)
  return out
}

export function scrollToSection(id: string, behavior: ScrollBehavior = 'smooth'): void {
  const el = document.getElementById(`section-${id}`)
  if (el) el.scrollIntoView({ block: 'start', behavior })
}

export function closeOverlays(): void {
  searchOpen.value = false
  helpOpen.value = false
  settingsOpen.value = false
}

/** 顶层节里包含指定节的那一个。专注模式以顶层节为单位。 */
export function topSectionOf(sections: Section[], id: string | null): Section | null {
  if (!id) return sections[0] ?? null
  for (const s of sections) {
    if (s.id === id) return s
    const found = (function walk(list: Section[]): boolean {
      return list.some((c) => c.id === id || walk(c.children))
    })(s.children)
    if (found) return s
  }
  return sections[0] ?? null
}
