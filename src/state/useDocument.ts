import { computed, ref, shallowRef } from 'vue'
import { decideCapabilities, isOn, type CapabilityId } from '../core/capabilities'
import { buildCrossRefs } from '../core/crossrefs'
import { detectFacets } from '../core/facets'
import { buildGlossary } from '../core/glossary'
import { documentId } from '../core/ids'
import { extractItems, groupItems } from '../core/items'
import { extractLinks } from '../core/links'
import { detectShape, type DocumentShape } from '../core/shape'
import { parseStructure } from '../core/structure'
import type { DocumentStructure } from '../core/types'
import { fileAdapter, type LoadedDocument } from '../platform/fileAdapter'
import { switchDocument, type ResolvedFold } from './useReadState'
import { prefs } from './usePrefs'

/**
 * 当前文档及其全部派生结构。
 *
 * 解析是同步且廉价的（对 400 行的文档是毫秒级），所以不做增量、不做缓存，
 * 换文档就整个重算。这一层的复杂度应该留给别处。
 */

const loaded = shallowRef<LoadedDocument | null>(null)
const structure = shallowRef<DocumentStructure | null>(null)
const shape = shallowRef<DocumentShape | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

export const docId = computed(() => (loaded.value ? documentId(loaded.value.name, loaded.value.raw) : ''))

export const facets = computed(() => (structure.value ? detectFacets(structure.value) : []))
export const items = computed(() => (structure.value ? extractItems(structure.value) : []))
export const itemGroups = computed(() => groupItems(items.value))
export const links = computed(() => (structure.value ? extractLinks(structure.value) : []))

/**
 * 这份文档该开哪些能力。
 *
 * 关键在于它是**减法**：不适用的能力整个从界面消失，而不是灰掉或藏起来。
 * 多余的功能不只是没用，它还在占注意力——设计文档上挂着一个「条目勾选」，
 * 会让人以为那些列表项是待办。
 */
export const capabilities = computed(() => {
  const parsed = structure.value
  const detected = shape.value
  if (!parsed || !detected) return []
  return decideCapabilities({
    structure: parsed,
    shape: detected,
    facets: detectFacets(parsed),
    items: extractItems(parsed),
    crossrefs: buildCrossRefs(parsed),
    glossary: buildGlossary(parsed),
  })
})

export function can(id: CapabilityId): boolean {
  return isOn(capabilities.value, id)
}

export const documentShape = computed(() => shape.value)
export const document = computed(() => loaded.value)
export const docStructure = computed(() => structure.value)
export const isLoading = computed(() => loading.value)
export const loadError = computed(() => error.value)

function adopt(next: LoadedDocument): void {
  const parsed = parseStructure(next.raw)

  // 形态识别必须在 switchDocument 之前：默认折叠态由它决定。
  // 三个派生量在这里是直接算的，不走上面的 computed——那些依赖 structure.value，
  // 而此刻还没赋值。
  const detected = detectShape({
    structure: parsed,
    facets: detectFacets(parsed),
    items: extractItems(parsed),
  })

  const fold: ResolvedFold = prefs.foldMode === 'auto' ? detected.foldMode : prefs.foldMode

  loaded.value = next
  structure.value = parsed
  shape.value = detected
  switchDocument(documentId(next.name, next.raw), parsed.sections, parsed.flat, fold)
  error.value = null
}

export async function openBuiltin(): Promise<void> {
  loading.value = true
  try {
    adopt(await fileAdapter.loadBuiltin())
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}

export async function openFile(file: File): Promise<void> {
  loading.value = true
  try {
    adopt(await fileAdapter.loadFromFile(file))
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}

export async function openText(text: string, name?: string): Promise<void> {
  loading.value = true
  try {
    adopt(await fileAdapter.loadFromText(text, name))
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}
