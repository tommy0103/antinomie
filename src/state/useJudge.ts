import { computed, ref, shallowRef } from 'vue'
import type { Verdict } from '../core/agent'

/**
 * Judge mode.
 *
 * Off by default, and off is the whole product: the deterministic layer renders
 * instantly, offline, with no key. Turning this on is the demo's second half —
 * the same document, the same interface, one flipped bit, and the chrome
 * rearranges because a different thing decided what it should be.
 *
 * The switch is also the consent. A visitor's document is not sent anywhere
 * until they flip it, and the label says what flipping it does. That is the
 * actual privacy boundary — an earlier version tried to redact the brief down
 * to headings instead, which leaked the outline anyway (the most identifying
 * part) while making the judge worse at its job.
 */

/**
 * Whether this deployment has the judge wired up at all.
 *
 * Null until asked. A build with no key behind it renders no switch — the same
 * subtraction the capability set performs on the document, applied to the demo's
 * own scaffolding: a control that cannot work is worse than an absent one,
 * because it invites a click that goes nowhere.
 */
const available = ref<boolean | null>(null)
export const judgeAvailable = computed(() => available.value === true)

export async function probeJudge(): Promise<void> {
  try {
    const res = await fetch('/api/judge', { method: 'GET' })
    const body = (await res.json()) as { configured?: boolean }
    available.value = body.configured === true
  } catch {
    available.value = false
  }
  // A returning reader may carry judge mode in localStorage from a deployment
  // that had a key. Without this the mode survives with no switch to leave it
  // by, and every document load spends a request learning that again.
  if (!available.value && mode.value === 'judge') setJudgeMode('rules')
}

export type JudgeMode = 'rules' | 'judge'
export type JudgeStatus = 'idle' | 'running' | 'done' | 'failed'

const MODE_KEY = 'antinomie:judge-mode:v1'
const CACHE_PREFIX = 'antinomie:judgment:v1:'

const mode = ref<JudgeMode>('rules')
const status = ref<JudgeStatus>('idle')
const error = ref<string | null>(null)
const judgment = shallowRef<Verdict | null>(null)
const elapsedMs = ref(0)
const turns = ref(0)

export const judgeMode = computed(() => mode.value)
export const judgeStatus = computed(() => status.value)
export const judgeError = computed(() => error.value)
export const judgeElapsed = computed(() => elapsedMs.value)
/** How many turns the investigation took — shown so the loop is not a black box */
export const judgeTurns = computed(() => turns.value)

/** The verdict in force, or null when the rules are deciding */
export const activeJudgment = computed(() => (mode.value === 'judge' ? judgment.value : null))

function cacheKey(docId: string): string {
  return CACHE_PREFIX + docId
}

/**
 * Cached per document, because a verdict on unchanged bytes is unchanged, and
 * paying nine seconds again to learn that is a bad trade for the reader.
 */
function readCache(docId: string): Verdict | null {
  try {
    const raw = localStorage.getItem(cacheKey(docId))
    return raw ? (JSON.parse(raw) as Verdict) : null
  } catch {
    return null
  }
}

function writeCache(docId: string, value: Verdict): void {
  try {
    localStorage.setItem(cacheKey(docId), JSON.stringify(value))
  } catch {
    // Quota or private mode: losing the cache costs latency, not correctness
  }
}

export function clearJudgment(): void {
  judgment.value = null
  status.value = 'idle'
  error.value = null
  elapsedMs.value = 0
  turns.value = 0
}

export async function requestJudgment(
  docId: string,
  source: string,
  name: string,
): Promise<void> {
  const cached = readCache(docId)
  if (cached) {
    judgment.value = cached
    status.value = 'done'
    return
  }

  status.value = 'running'
  error.value = null
  const started = Date.now()

  try {
    const res = await fetch('/api/judge', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source, name }),
    })
    const payload = (await res.json()) as {
      ok: boolean
      verdict?: Verdict
      error?: string
      turns?: number
    }
    if (!payload.ok || !payload.verdict) throw new Error(payload.error ?? 'unknown')

    judgment.value = payload.verdict
    turns.value = payload.turns ?? 0
    writeCache(docId, payload.verdict)
    status.value = 'done'
  } catch (e) {
    // Failure is not fatal: the rules keep deciding, exactly as they do with the
    // switch off. The reader is told, because a silent downgrade would make the
    // switch look broken rather than unavailable.
    judgment.value = null
    error.value = e instanceof Error ? e.message : String(e)
    status.value = 'failed'
  } finally {
    elapsedMs.value = Date.now() - started
  }
}

export function setJudgeMode(next: JudgeMode): void {
  mode.value = next
  try {
    localStorage.setItem(MODE_KEY, next)
  } catch {
    // Preference only
  }
}

export function restoreJudgeMode(): void {
  try {
    const stored = localStorage.getItem(MODE_KEY)
    if (stored === 'judge' || stored === 'rules') mode.value = stored
  } catch {
    // Default stays 'rules', which is the safe direction
  }
}
