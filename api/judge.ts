import Anthropic from '@anthropic-ai/sdk'
import { JUDGE_SYSTEM, JUDGMENT_SCHEMA, buildJudgePrompt, type DocumentBrief } from '../src/core/judge'

/**
 * The judge endpoint.
 *
 * Server-side because the key has to stay off the client, and because this is a
 * public demo — anyone can open it and drop in a document, so the one place that
 * can spend money needs a size cap in front of it.
 *
 * Structured output goes through **forced tool use** rather than
 * `output_config.format`. The latter is the documented way and was tried first;
 * the gateway this deploys against silently drops the parameter and returns
 * prose, which fails open into "the judge said something unparseable". Forced
 * tool use is older, is relayed by every gateway, and fails closed: either a
 * `tool_use` block matching the schema comes back, or nothing does.
 */

const MODEL = process.env.JUDGE_MODEL ?? 'claude-opus-5'
/** A judgment is a few hundred tokens; the rest is headroom for thinking */
const MAX_TOKENS = 8000
/**
 * Effort. The task is bounded — read a heading tree, choose from seven
 * capabilities — and the deterministic layer has already rendered, so the judge
 * is an upgrade arriving late rather than a blocking call. Latency is the thing
 * worth buying down here; quality is re-checked whenever this changes.
 */
const EFFORT = (process.env.JUDGE_EFFORT ?? 'low') as 'low' | 'medium' | 'high'
/** Bounds what one visitor can spend in a single call */
const MAX_BRIEF_BYTES = 60_000

const TOOL_NAME = 'verdict'

export interface JudgeSuccess {
  ok: true
  raw: unknown
  model: string
  usage: { input: number; output: number }
}
export interface JudgeFailure {
  ok: false
  error: string
}

export async function runJudge(brief: DocumentBrief): Promise<JudgeSuccess | JudgeFailure> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return { ok: false, error: 'no-key' }

  const client = new Anthropic({ apiKey, baseURL: process.env.ANTHROPIC_BASE_URL })

  let response
  try {
    response = await client.messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: JUDGE_SYSTEM,
      tools: [
        {
          name: TOOL_NAME,
          description: '提交对这份文档的判定',
          input_schema: JUDGMENT_SCHEMA as unknown as Anthropic.Tool['input_schema'],
        },
      ],
      tool_choice: { type: 'tool', name: TOOL_NAME },
      output_config: { effort: EFFORT },
      messages: [{ role: 'user', content: buildJudgePrompt(brief) }],
    })
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }

  // Safety classifiers can decline; content is empty or partial in that case, so
  // this has to be checked before reading any block
  if (response.stop_reason === 'refusal') return { ok: false, error: 'refusal' }

  const block = response.content.find((b) => b.type === 'tool_use')
  if (!block || block.type !== 'tool_use') return { ok: false, error: 'no-verdict' }

  return {
    ok: true,
    raw: block.input,
    model: response.model,
    usage: { input: response.usage.input_tokens, output: response.usage.output_tokens },
  }
}

/** Minimal request/response shape, so the same handler serves Vercel and Vite dev */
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

  if (req.method !== 'POST') return send(405, { ok: false, error: 'method' })

  let brief: DocumentBrief
  try {
    const text = await readBody(req)
    if (text.length > MAX_BRIEF_BYTES) return send(413, { ok: false, error: 'too-large' })
    brief = JSON.parse(text) as DocumentBrief
  } catch {
    return send(400, { ok: false, error: 'bad-json' })
  }

  if (!brief || !Array.isArray(brief.headings)) {
    return send(400, { ok: false, error: 'bad-brief' })
  }

  const result = await runJudge(brief)
  // A failed judgment is not a failed request: the client falls back to rules,
  // and a 500 here would just be noise in the browser console
  send(200, result)
}
