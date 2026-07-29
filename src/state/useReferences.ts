import { computed, ref, watch } from 'vue'
import { buildCrossRefs, type CrossRef } from '../core/crossrefs'
import { buildGlossary, glossaryIndex } from '../core/glossary'
import type { Section } from '../core/types'
import { docStructure } from './useDocument'
import { revealSection } from './useReadState'
import { cursorId, focusMode, scrollToSection, visibleId } from './useUi'

/**
 * 文档内引用的界面状态。
 *
 * 核心主张：**读到 `§4.1` 或读到「override」时，不该被迫离开当前位置。**
 *
 * 这里合并了两种触发方式，因为它们是同一个需求：
 *   - `§4.1` 是**显式引用**，作者明确在指路
 *   - `override` 是**隐式引用**，作者假定你还记得 §5.6 定义过它
 *
 * 隐式那种更耗人——你甚至不确定这个词是不是被定义过。而两者最终都解析到
 * 同一种东西（一个 Section），所以共用同一套悬停预览与返回栈。
 *
 * 「读着读着得回头重读」在设计文档里往往不是注意力涣散，而是被引用逼的：
 * 你是主动翻回去查的，代价是丢失阅读位置。所以第一优先是**就地预览**。
 */

export const crossrefs = computed(() =>
  docStructure.value ? buildCrossRefs(docStructure.value) : null,
)

export const glossary = computed(() =>
  docStructure.value ? buildGlossary(docStructure.value) : [],
)

export const glossaryByTerm = computed(() => glossaryIndex(glossary.value))

export interface PreviewState {
  section: Section
  /** 触发预览的元素在视口里的位置 */
  anchor: DOMRect
  backlinks: CrossRef[]
  /** 显式的 §N 引用，还是隐式的术语 */
  kind: 'ref' | 'term'
  /** kind 为 term 时，它在全文出现了多少次 */
  usages?: number
}

export const preview = ref<PreviewState | null>(null)

/**
 * 就地展开。
 *
 * 悬停预览解决「看一眼就够」，返回栈解决「得跳过去读完」，这一条解决中间那段：
 * **要一直看着它，同时继续读手上这段。**
 *
 * 之前这个需求做成了侧栏（钉住），失败了。失败的原因不是概念错，是形式错：
 * 侧栏里是 340px 宽、更小字号、行断得完全不同的另一个版本——你不是在对照，
 * 是在看同一份内容的两种排版，眼睛还得横跨半个屏幕重新建立方位。
 * 它本质上是「文档的第二个、更差的副本」。
 *
 * 就地展开把目标节**插进你正在读的位置**：同样的宽度、同样的字号、同样的排版，
 * 眼动距离为零。更重要的是它不要求新习惯——你本来就在悬停看预览，这只是多按一下。
 */
export interface Expansion {
  id: string
  section: Section
}

export const expansions = ref<Expansion[]>([])

/** 能容纳展开块的块级祖先。插在段落中间会把一句话劈开。 */
const BLOCK_TAGS = new Set(['P', 'LI', 'TD', 'TH', 'BLOCKQUOTE', 'PRE', 'DIV', 'TABLE'])

function blockAncestor(el: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = el
  while (node && node !== document.body) {
    if (BLOCK_TAGS.has(node.tagName) && node.classList.contains('node-content')) return node
    if (BLOCK_TAGS.has(node.tagName) && node.parentElement?.classList.contains('node-content')) return node
    node = node.parentElement
  }
  return el.closest('p, li, blockquote, pre, table') as HTMLElement | null
}

let seq = 0

/** 在触发元素所在的块之后插一个占位符，交给 Vue 用 Teleport 填内容 */
export function expandHere(section: Section, anchor: HTMLElement): void {
  const block = blockAncestor(anchor)
  if (!block || !block.parentNode) return

  const id = `x${++seq}`
  const slot = document.createElement('div')
  slot.className = 'xref-slot'
  slot.dataset.expand = id
  block.parentNode.insertBefore(slot, block.nextSibling)

  hidePreview()
  expansions.value = [...expansions.value, { id, section }]
}

export function collapseExpansion(id: string): void {
  expansions.value = expansions.value.filter((e) => e.id !== id)
  // Teleport 卸载之后才移除占位符，否则会在 Vue 手里把节点抽走
  requestAnimationFrame(() => {
    document.querySelector(`[data-expand="${id}"]`)?.remove()
  })
}

export function collapseAllExpansions(): void {
  for (const e of [...expansions.value]) collapseExpansion(e.id)
}

/**
 * 返回栈。
 *
 * 预览解决「看一眼就够」的情况，返回栈解决剩下的：确实需要跳过去读完整的那一节。
 * 没有返回栈的跳转是单向的——跳过去之后原来的位置就丢了，而「跟着引用翻过去、
 * 然后回不来」正是这类文档里丢失阅读位置的主要途径。
 *
 * 记的是**精确滚动位置**而不是节 id：回到节的开头和回到你刚才那一行是两回事，
 * 后者才叫回来。
 */
export interface NavEntry {
  sectionId: string | null
  scrollTop: number
  /** 返回按钮上显示的去处 */
  label: string
}

export const navStack = ref<NavEntry[]>([])

function activeScroller(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.focus-scroll, .reader')
}

function currentEntry(): NavEntry {
  const structure = docStructure.value
  // 标签要写「你刚才在看哪」，所以优先取滚动位置对应的节。
  // cursorId 是键盘光标，用鼠标滚动时它根本不动——拿它当标签会写错去处，
  // 而写清去处正是这个按钮存在的全部意义。
  const here = visibleId.value ?? cursorId.value
  const at = structure?.flat.find((s) => s.id === here) ?? null
  return {
    sectionId: here,
    scrollTop: activeScroller()?.scrollTop ?? 0,
    label: at?.title ?? '原处',
  }
}

export function canGoBack(): boolean {
  return navStack.value.length > 0
}

export function goBack(): void {
  const entry = navStack.value.pop()
  if (!entry) return
  hidePreview()
  cursorId.value = entry.sectionId
  requestAnimationFrame(() => {
    activeScroller()?.scrollTo({ top: entry.scrollTop, behavior: 'smooth' })
  })
}

export function sectionForRef(target: string): Section | null {
  return crossrefs.value?.byNumber.get(target) ?? null
}

export function showPreview(target: string, anchor: DOMRect): void {
  const section = sectionForRef(target)
  if (!section) return
  preview.value = {
    section,
    anchor,
    kind: 'ref',
    backlinks: crossrefs.value?.backlinks.get(section.id) ?? [],
  }
}

export function showTermPreview(term: string, anchor: DOMRect): void {
  const entry = glossaryByTerm.value.get(term.toLowerCase())
  if (!entry) return
  preview.value = {
    section: entry.section,
    anchor,
    kind: 'term',
    usages: entry.count,
    backlinks: crossrefs.value?.backlinks.get(entry.section.id) ?? [],
  }
}

/** 术语跳转：目标同样是一个 Section，走的是同一条返回栈 */
export function gotoTerm(term: string): void {
  const entry = glossaryByTerm.value.get(term.toLowerCase())
  if (entry) gotoSection(entry.section)
}

/**
 * 关闭预览要有宽限期。
 *
 * 鼠标从 `§5.3` 移向卡片的路上，必然会先离开触发元素——如果那一刻立刻关掉，
 * 卡片上的按钮就永远点不到。所以离开时只是**排期**关闭，进入卡片则取消排期。
 */
let hideTimer: number | undefined

export function hidePreview(): void {
  window.clearTimeout(hideTimer)
  preview.value = null
}

export function scheduleHide(delay = 220): void {
  window.clearTimeout(hideTimer)
  hideTimer = window.setTimeout(() => {
    preview.value = null
  }, delay)
}

export function cancelHide(): void {
  window.clearTimeout(hideTimer)
}

/** 换文档时展开块必须清空——它们指向的是上一份文档的节 */
watch(docStructure, () => {
  expansions.value = []
  document.querySelectorAll('.xref-slot').forEach((el) => el.remove())
  navStack.value = []
})

/** 预览不够时才跳转。跳转会展开目标节及其祖先，避免跳过去看到一片折叠。 */
export function gotoRef(target: string): void {
  const section = sectionForRef(target)
  if (section) gotoSection(section)
}

function gotoSection(section: Section): void {
  const structure = docStructure.value
  if (!structure) return

  // 先把当前位置压栈，再跳——顺序反了就记成目标位置了
  navStack.value.push(currentEntry())
  hidePreview()
  focusMode.value = false
  revealSection(section, structure.flat)
  cursorId.value = section.id
  requestAnimationFrame(() => scrollToSection(section.id))
}

/** 供正文里的取词预览用：目标节的开头几句 */
export function excerptOf(section: Section, max = 140): string {
  const text = (section.body || section.content)
    .split('\n')
    .filter((l) => l.trim() && !/^\s{0,3}(`{3,}|~{3,}|\||#)/.test(l))
    .join(' ')
    .replace(/[*_`>]/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > max ? `${text.slice(0, max)}…` : text
}
