import { computed, ref, shallowRef } from 'vue'
import {
  CAPABILITIES,
  decideCapabilities,
  isOn,
  type CapabilityId,
  type CapabilityVerdict,
} from '../core/capabilities'
import { buildCrossRefs } from '../core/crossrefs'
import { detectFacets } from '../core/facets'
import { buildGlossary } from '../core/glossary'
import { locateFacets, locateTerms, notationPattern } from '../core/locate'
import { documentId } from '../core/ids'
import { extractItems, groupItems } from '../core/items'
import { extractLinks } from '../core/links'
import { detectShape, type DocumentShape } from '../core/shape'
import { parseStructure } from '../core/structure'
import type { DocumentStructure } from '../core/types'
import { fileAdapter, type LoadedDocument } from '../platform/fileAdapter'
import { activeJudgment, clearJudgment, judgeMode, requestJudgment } from './useJudge'
import { hasInteracted, setAllCollapsed, switchDocument, type ResolvedFold } from './useReadState'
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

/**
 * Raw detector output, before the capability verdict is applied.
 *
 * The gated version below is what the UI reads. The two have to be separate
 * because `decideCapabilities` consumes the raw values — gating in one computed
 * would make the capability set depend on itself.
 */
const detectedFacets = computed(() => (structure.value ? detectFacets(structure.value) : []))

/**
 * Facets, gated by the verdict.
 *
 * These capability checks were missing, which made the settings panel a liar:
 * it listed seven capabilities under "enabled for this document" while five of
 * them controlled nothing at all — the chips were driven by whether the detector
 * happened to find something, not by whether the capability was on. A verdict
 * that changes nothing on screen is decoration, and it made the judge look far
 * more consequential than it was.
 */
export const facets = computed(() => {
  if (!can('facets')) return []
  const verdict = activeJudgment.value
  const parsed = structure.value
  // In agent mode the field names come from something that read the document,
  // so a schema that is not whole-line bold is no longer invisible
  if (verdict && parsed) return locateFacets(parsed, verdict.facetFields)
  return detectedFacets.value
})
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
export const capabilities = computed<CapabilityVerdict[]>(() => {
  const parsed = structure.value
  const detected = shape.value
  if (!parsed || !detected) return []

  // A verdict, when there is one, replaces the rules wholesale rather than
  // merging with them. Mixing the two would leave the settings panel unable to
  // say which decided what — and that panel is the only thing standing between
  // "the feature vanished for a reason" and "the feature is broken".
  const verdict = activeJudgment.value
  if (verdict) {
    return CAPABILITIES.map((c) => {
      const judged = verdict.capabilities.find((v) => v.id === c.id)
      return { id: c.id, label: c.label, on: judged?.on ?? false, reason: judged?.reason ?? '' }
    })
  }

  return decideCapabilities({
    structure: parsed,
    shape: detected,
    facets: detectedFacets.value,
    items: items.value,
    crossrefs: buildCrossRefs(parsed),
    glossary: buildGlossary(parsed),
  })
})

/**
 * The glossary in force.
 *
 * Both paths return the same shape — a term bound to the Section that defines
 * it — so hover preview, inline expansion and the return stack never learn
 * which one produced it. The judge's terms are verified against the document
 * first (`resolveTerms`), so this cannot contain a word the document lacks.
 */
export const glossary = computed(() => {
  const parsed = structure.value
  if (!parsed || !can('glossary')) return []
  const verdict = activeJudgment.value
  return verdict ? locateTerms(parsed, verdict.terms) : buildGlossary(parsed)
})

/**
 * The reference notation in force.
 *
 * Null under the rules, where `buildCrossRefs` falls back to its own `§N` regex
 * plus the letter-prefix hack. Under the agent it is whatever the document
 * actually uses, which is how a `G1`–`G8` scheme stops needing a special case.
 */
export const refNotation = computed(() => {
  const verdict = activeJudgment.value
  return verdict ? notationPattern(verdict.crossrefNotation?.examples ?? []) : null
})

/** What decided the current capability set — shown in the settings panel */
export const verdictSource = computed<'rules' | 'judge'>(() =>
  activeJudgment.value ? 'judge' : 'rules',
)

/** The judge's free-form shape label, when it is the one deciding */
export const judgedKind = computed(() => activeJudgment.value?.kind ?? null)
export const judgedKindReason = computed(() => activeJudgment.value?.kindReason ?? null)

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

  const id = documentId(next.name, next.raw)

  loaded.value = next
  structure.value = parsed
  shape.value = detected
  switchDocument(id, parsed.sections, parsed.flat, fold)
  error.value = null

  // A verdict belongs to a document, not to the session
  clearJudgment()
  if (judgeMode.value === 'judge') {
    void requestJudgment(id, next.raw, next.name).then(() => applyJudgedFold(parsed))
  }
}

/**
 * Apply the verdict's fold, but only into an untouched document.
 *
 * The fold is decided at open time and the verdict lands seconds later, so
 * without this a document could sit collapsed while the panel said folding
 * would break its argument. Re-folding under someone who has started reading is
 * the worse failure though — the same reason pacing was removed. So this only
 * fires while nothing has been touched, which in practice means the verdict
 * arrived before the reader did.
 */
function applyJudgedFold(parsed: DocumentStructure): void {
  const verdict = activeJudgment.value
  if (!verdict || prefs.foldMode !== 'auto' || hasInteracted()) return
  const wantCollapsed = verdict.fold === 'all'
  setAllCollapsed(parsed.flat, parsed.sections, wantCollapsed)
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
