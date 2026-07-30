import Anthropic from '@anthropic-ai/sdk'
import {
  AGENT_SYSTEM,
  MAX_TURNS,
  READ_WINDOW,
  TIME_BUDGET_MS,
  TOOLS,
  firstMessage,
  type Verdict,
} from '../src/core/agent'
import { CAPABILITY_IDS } from '../src/core/capabilities'

/**
 * The agent loop.
 *
 * Server-side because the key has to stay off the client, and because a public
 * demo needs the one place that spends money to have a cap in front of it.
 *
 * The tools run against the raw document text and nothing else. There is no
 * import of `structure.ts`, `facets.ts`, `items.ts` or `crossrefs.ts` here, and
 * that absence is the design: those modules decide things, and anything that
 * decides things belongs downstream of the agent, not inside its loop.
 */

const MODEL = process.env.JUDGE_MODEL ?? 'claude-opus-5'
const MAX_TOKENS = 8000
/** Bounds what one visitor can spend */
const MAX_DOC_CHARS = 200_000
const GREP_LIMIT = 60

export interface AgentSuccess {
  ok: true
  verdict: Verdict
  turns: number
  usage: { input: number; output: number }
}
export interface AgentFailure {
  ok: false
  error: string
}

function readLines(lines: string[], from: unknown, to: unknown): string {
  const start = Math.max(1, Number(from) || 1)
  const end = Math.min(lines.length, Number(to) || start + READ_WINDOW - 1, start + READ_WINDOW - 1)
  if (start > lines.length) return `（文档只有 ${lines.length} 行）`
  const out = []
  for (let i = start; i <= end; i++) out.push(`${i}\t${lines[i - 1]}`)
  const tail = end < lines.length ? `\n（还有 ${lines.length - end} 行未读）` : '\n（已到文末）'
  return out.join('\n') + tail
}

function grep(lines: string[], pattern: unknown, ignoreCase: unknown): string {
  if (typeof pattern !== 'string' || !pattern) return '（pattern 为空）'
  let re: RegExp
  try {
    re = new RegExp(pattern, ignoreCase ? 'i' : '')
  } catch (e) {
    return `（正则无效：${e instanceof Error ? e.message : 'error'}）`
  }
  const hits: string[] = []
  for (let i = 0; i < lines.length && hits.length < GREP_LIMIT; i++) {
    if (re.test(lines[i])) hits.push(`${i + 1}\t${lines[i]}`)
  }
  if (!hits.length) return '（无匹配）'
  const more = hits.length === GREP_LIMIT ? `\n（只显示前 ${GREP_LIMIT} 条）` : ''
  return `${hits.length} 处匹配：\n${hits.join('\n')}${more}`
}

/** Shape and completeness only — whether a claim is true is settled by locating it */
function validate(raw: unknown): Verdict | null {
  if (!raw || typeof raw !== 'object') return null
  const v = raw as Record<string, unknown>
  if (typeof v.kind !== 'string' || !v.kind.trim()) return null
  if (v.fold !== 'all' && v.fold !== 'none') return null
  if (!Array.isArray(v.capabilities)) return null

  const allowed = new Set<string>(CAPABILITY_IDS)
  const capabilities = []
  for (const c of v.capabilities) {
    if (!c || typeof c !== 'object') continue
    const { id, on, reason } = c as Record<string, unknown>
    if (typeof id !== 'string' || !allowed.has(id)) continue
    if (typeof on !== 'boolean' || typeof reason !== 'string') continue
    capabilities.push({ id: id as Verdict['capabilities'][number]['id'], on, reason })
  }
  // A partial verdict would leave the panel unable to say who decided what
  if (capabilities.length !== CAPABILITY_IDS.length) return null

  const terms = (Array.isArray(v.terms) ? v.terms : [])
    .filter((t): t is { term: string; definedUnder: string } =>
      !!t && typeof t === 'object' &&
      typeof (t as Record<string, unknown>).term === 'string' &&
      typeof (t as Record<string, unknown>).definedUnder === 'string')
    .map((t) => ({ term: t.term.trim(), definedUnder: t.definedUnder.trim() }))

  const facetFields = (Array.isArray(v.facetFields) ? v.facetFields : [])
    .filter((f): f is string => typeof f === 'string' && !!f.trim())
    .map((f) => f.trim())

  let crossrefNotation: Verdict['crossrefNotation'] = null
  const n = v.crossrefNotation
  if (n && typeof n === 'object') {
    const { describes, examples } = n as Record<string, unknown>
    if (typeof describes === 'string' && Array.isArray(examples)) {
      crossrefNotation = {
        describes,
        examples: examples.filter((e): e is string => typeof e === 'string'),
      }
    }
  }

  return {
    kind: v.kind.trim().slice(0, 12),
    kindReason: typeof v.kindReason === 'string' ? v.kindReason.slice(0, 200) : '',
    fold: v.fold,
    capabilities,
    terms,
    facetFields,
    crossrefNotation,
  }
}

export async function runAgent(source: string, name: string): Promise<AgentSuccess | AgentFailure> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return { ok: false, error: 'no-key' }
  if (source.length > MAX_DOC_CHARS) return { ok: false, error: 'too-large' }

  const client = new Anthropic({ apiKey, baseURL: process.env.ANTHROPIC_BASE_URL })
  const lines = source.split('\n')

  const messages: Anthropic.MessageParam[] = [
    { role: 'user', content: firstMessage(lines.length, name) },
  ]
  let inputTokens = 0
  let outputTokens = 0
  const deadline = Date.now() + TIME_BUDGET_MS

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    // Checked before spending, not after: a turn started near the deadline is
    // one the platform kills partway through
    if (Date.now() > deadline) return { ok: false, error: 'timeout' }

    let response: Anthropic.Message
    try {
      response = await client.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: AGENT_SYSTEM,
        tools: TOOLS as unknown as Anthropic.Tool[],
        messages,
      })
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }

    inputTokens += response.usage.input_tokens
    outputTokens += response.usage.output_tokens

    if (response.stop_reason === 'refusal') return { ok: false, error: 'refusal' }

    const calls = response.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use',
    )
    if (!calls.length) {
      // It stopped without submitting; nudge once rather than failing outright
      messages.push({ role: 'assistant', content: response.content })
      messages.push({ role: 'user', content: '请调用 submit_verdict 提交判定。' })
      continue
    }

    const submit = calls.find((c) => c.name === 'submit_verdict')
    if (submit) {
      const verdict = validate(submit.input)
      if (!verdict) return { ok: false, error: 'invalid-verdict' }
      return {
        ok: true,
        verdict,
        turns: turn + 1,
        usage: { input: inputTokens, output: outputTokens },
      }
    }

    messages.push({ role: 'assistant', content: response.content })
    messages.push({
      role: 'user',
      content: calls.map((call) => {
        const input = call.input as Record<string, unknown>
        const text =
          call.name === 'read_lines'
            ? readLines(lines, input.from, input.to)
            : call.name === 'grep'
              ? grep(lines, input.pattern, input.ignoreCase)
              : `（未知工具 ${call.name}）`
        return { type: 'tool_result' as const, tool_use_id: call.id, content: text }
      }),
    })
  }

  return { ok: false, error: 'no-verdict' }
}

interface Req {
  method?: string
  body?: unknown
  on(event: string, cb: (chunk?: unknown) => void): void
}
interface Res {
  statusCode: number
  setHeader(k: string, v: string): void
  end(body?: string): void
}

async function readBody(req: Req): Promise<string> {
  if (typeof req.body === 'string') return req.body
  if (req.body && typeof req.body === 'object') return JSON.stringify(req.body)
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', (c) => {
      data += c
    })
    req.on('end', () => resolve(data))
    req.on('error', reject)
  })
}

export default async function handler(req: Req, res: Res): Promise<void> {
  const send = (status: number, body: unknown) => {
    res.statusCode = status
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.end(JSON.stringify(body))
  }

  // A deployment without a key should not show a switch that cannot work.
  // Asking the server beats a build-time flag: the same bundle behaves correctly
  // with or without a key, and adding one later needs no rebuild.
  if (req.method === 'GET') {
    return send(200, { configured: !!process.env.ANTHROPIC_API_KEY })
  }
  if (req.method !== 'POST') return send(405, { ok: false, error: 'method' })

  let payload: { source?: unknown; name?: unknown }
  try {
    const text = await readBody(req)
    if (text.length > MAX_DOC_CHARS + 4096) return send(413, { ok: false, error: 'too-large' })
    payload = JSON.parse(text)
  } catch {
    return send(400, { ok: false, error: 'bad-json' })
  }

  if (typeof payload.source !== 'string' || !payload.source.trim()) {
    return send(400, { ok: false, error: 'no-source' })
  }

  const result = await runAgent(
    payload.source,
    typeof payload.name === 'string' ? payload.name : '未命名文档',
  )
  // A failed judgment is not a failed request: the client falls back to rules
  send(200, result)
}
