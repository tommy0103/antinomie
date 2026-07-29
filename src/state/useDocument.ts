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
 * The current document and everything derived from it.
 *
 * Parsing is synchronous and cheap (milliseconds for a 400-line document), so
 * there is no incrementality and no caching: switching documents recomputes
 * everything. Complexity belongs elsewhere.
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
 * Which capabilities this document turns on.
 *
 * The point is that it **subtracts**: a capability that does not apply vanishes
 * from the UI rather than being greyed out or hidden away. A superfluous feature
 * is not merely useless — an "item checklist" hanging off a design document
 * implies those list items are tasks.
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

  // Shape detection must run before switchDocument: it decides the default fold
  // state. The derived values are computed inline here rather than via the
  // computeds above, which depend on structure.value — not yet assigned.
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

/** Which bundled sample is currently shown; null once a user file is loaded */
const builtinId = ref<string | null>(null)
export const activeBuiltin = computed(() => builtinId.value)

export async function openBuiltin(id?: string): Promise<void> {
  loading.value = true
  try {
    adopt(await fileAdapter.loadBuiltin(id))
    builtinId.value = id ?? 'list'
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
    builtinId.value = null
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
