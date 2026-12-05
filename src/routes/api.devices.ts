import { createFileRoute } from '@tanstack/react-router'
import { Client } from '@run-cloud/sdk'
import { guardStatus, requireApproval } from '@/lib/hitlServer'

/**
 * Cloud device router.
 *
 * Policy
 *   1. Primary: revyl — 1,200 free minutes/month. Elapsed active minutes are
 *      tracked per session, not guessed per request.
 *   2. Fallback: run_cloud (https://mcp.run.cloud/mcp). Switched to the moment
 *      revyl reports quota/rate-limit, times out, or a session fails.
 *   3. HITL: any external submit, payment, OTP/CAPTCHA or client message needs
 *      an approved checkpoint before it runs.
 *
 * Keys stay server-side. The client only receives status, quota and a
 * short-lived capability URL for a started session.
 */

const REVYL_MCP = 'https://backend.revyl.ai/api/v1/mcp'
const RUNCLOUD_MCP = 'https://mcp.run.cloud/mcp'
const APPETIZE_API = 'https://api.appetize.io/v1'
const NAME = 'nspaces-device'
const IDLE_CAP_MS = 90 * 1000

type ProviderId = 'revyl' | 'runcloud' | 'appetize'
type FailReason = 'quota' | 'rate_limit' | 'timeout' | 'session' | 'auth' | 'unconfigured'

interface Session {
  id: string
  provider: ProviderId
  startedAt: number
  lastBeat: number
  endedAt: number | null
  minutes: number
  note: string
}

interface RouterState {
  sessions: Session[]
  lastProvider: ProviderId | null
  lastAt: number | null
  lastFallback: { from: ProviderId; to: ProviderId; reason: FailReason; at: number } | null
}

const LIMITS: Record<ProviderId, number> = { revyl: 1200, runcloud: 600, appetize: 30 }

const globalForRouter = globalThis as typeof globalThis & { __nspacesDeviceRouter?: RouterState }

function router(): RouterState {
  if (!globalForRouter.__nspacesDeviceRouter) {
    globalForRouter.__nspacesDeviceRouter = { sessions: [], lastProvider: null, lastAt: null, lastFallback: null }
  }
  return globalForRouter.__nspacesDeviceRouter
}

function minutesOf(s: Session): number {
  const end = s.endedAt ?? s.lastBeat
  return Math.max(0, Math.round(((end - s.startedAt) / 60000) * 10) / 10)
}

function used(provider: ProviderId): number {
  const r = router()
  return Math.round(r.sessions.filter((s) => s.provider === provider).reduce((sum, s) => sum + minutesOf(s), 0) * 10) / 10
}

function quota() {
  const r = router()
  const build = (id: ProviderId) => ({
    used: used(id),
    limit: LIMITS[id],
    remaining: Math.max(0, Math.round((LIMITS[id] - used(id)) * 10) / 10),
  })
  return {
    revyl: build('revyl'),
    runcloud: build('runcloud'),
    appetize: build('appetize'),
    sessions: r.sessions.length,
    live: r.sessions.filter((s) => !s.endedAt).length,
    lastProvider: r.lastProvider,
    lastAt: r.lastAt,
    lastFallback: r.lastFallback,
  }
}

function revylKey(): string {
  return String(process.env['REVYL_API_KEY'] || process.env['REVYL_TOKEN'] || '').trim()
}

function runCloudKey(): string {
  return String(process.env['RUN_CLOUD_API_KEY'] || process.env['RUN_CLOUD_API_TOKEN'] || '').trim()
}

function appetizeKey(): string {
  return String(process.env['APPETIZE_API_KEY'] || process.env['APPETIZE_TOKEN'] || '').trim()
}

function runCloud(): Client {
  return new Client({
    apiKey: runCloudKey(),
    apiUrl: process.env['RUN_CLOUD_API_URL'] || 'https://api.run.cloud',
  })
}

/** Classify a failure so the router knows whether to fall back. */
function classify(status: number | null, message: string): FailReason {
  const m = message.toLowerCase()
  if (status === 429 || m.includes('rate limit') || m.includes('too many')) return 'rate_limit'
  if (m.includes('quota') || m.includes('credit') || m.includes('limit reached') || m.includes('minutes')) return 'quota'
  if (m.includes('timeout') || m.includes('timed out') || m.includes('aborted') || m.includes('etimedout')) return 'timeout'
  if (status === 401 || status === 403 || m.includes('unauthorized') || m.includes('api key')) return 'auth'
  if (status && status >= 500) return 'session'
  return 'session'
}

/** One MCP JSON-RPC round trip against revyl, with a hard timeout. */
async function revylMcp(method: string, params: Record<string, unknown>, timeoutMs = 12000) {
  const key = revylKey()
  if (!key) throw Object.assign(new Error('revyl key missing'), { reason: 'unconfigured' as FailReason })
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(REVYL_MCP, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
    })
    const text = await res.text()
    let json: any = null
    try {
      json = JSON.parse(text)
    } catch {
      const line = text
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.startsWith('{'))
        .pop()
      if (line) {
        try {
          json = JSON.parse(line)
        } catch {
          json = null
        }
      }
    }
    if (!res.ok) {
      const msg = json?.error?.message || text.slice(0, 160) || `HTTP ${res.status}`
      throw Object.assign(new Error(msg), { reason: classify(res.status, msg), status: res.status })
    }
    return { json, text }
  } catch (e) {
    const err = e as Error & { reason?: FailReason; status?: number }
    if (!err.reason) {
      const reason = classify(err.status ?? null, err.message)
      throw Object.assign(err, { reason })
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

async function revylHealth() {
  if (!revylKey()) {
    return {
      id: 'revyl' as ProviderId,
      label: 'Revyl',
      configured: false,
      reachable: false,
      freeMinutes: LIMITS.revyl,
      detail: 'Add REVYL_API_KEY to open the 1,200 free minutes/month tier.',
    }
  }
  try {
    const r = await revylMcp('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'nspaces-workspace', version: '1.0.0' },
    })
    return {
      id: 'revyl' as ProviderId,
      label: 'Revyl',
      configured: true,
      reachable: true,
      freeMinutes: LIMITS.revyl,
      server: r.json?.result?.serverInfo?.name || 'revyl',
      detail: `MCP handshake ok (${r.json?.result?.serverInfo?.name || 'revyl'}).`,
    }
  } catch (e) {
    const err = e as Error & { reason?: FailReason }
    return {
      id: 'revyl' as ProviderId,
      label: 'Revyl',
      configured: true,
      reachable: false,
      freeMinutes: LIMITS.revyl,
      reason: err.reason || 'session',
      detail: `MCP ${err.reason || 'error'}: ${err.message}`,
    }
  }
}

async function runCloudHealth() {
  if (!runCloudKey()) {
    return {
      id: 'runcloud' as ProviderId,
      label: 'Run Cloud',
      configured: false,
      reachable: false,
      mcp: RUNCLOUD_MCP,
      detail: 'Add RUN_CLOUD_API_KEY for the paid fallback tier ($0.02/active min).',
    }
  }
  try {
    const c = runCloud()
    const list = await c.sandboxes.list({ name: NAME })
    const live = list.find((s) => s.state === 'running')
    return {
      id: 'runcloud' as ProviderId,
      label: 'Run Cloud',
      configured: true,
      reachable: true,
      mcp: RUNCLOUD_MCP,
      sandboxId: live?.id || null,
      detail: live ? `Sandbox ${live.id} is running.` : 'API reachable, no live sandbox.',
    }
  } catch (e) {
    return {
      id: 'runcloud' as ProviderId,
      label: 'Run Cloud',
      configured: true,
      reachable: false,
      mcp: RUNCLOUD_MCP,
      detail: `API error: ${(e as Error).message}`,
    }
  }
}

async function appetizeHealth() {
  if (!appetizeKey()) {
    return {
      id: 'appetize' as ProviderId,
      label: 'Appetize',
      configured: false,
      reachable: false,
      freeMinutes: LIMITS.appetize,
      detail: 'Optional 30 free minutes/month for IPA and APK runs.',
    }
  }
  try {
    const res = await fetch(`${APPETIZE_API}/apps?page=0`, { headers: { 'x-api-key': appetizeKey() } })
    return {
      id: 'appetize' as ProviderId,
      label: 'Appetize',
      configured: true,
      reachable: res.ok,
      freeMinutes: LIMITS.appetize,
      detail: res.ok ? 'App catalogue reachable.' : `Answered ${res.status}.`,
    }
  } catch (e) {
    return {
      id: 'appetize' as ProviderId,
      label: 'Appetize',
      configured: true,
      reachable: false,
      freeMinutes: LIMITS.appetize,
      detail: `Unreachable: ${(e as Error).message}`,
    }
  }
}

function openSession(provider: ProviderId, note: string): Session {
  const s: Session = {
    id: 'sess_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    provider,
    startedAt: Date.now(),
    lastBeat: Date.now(),
    endedAt: null,
    minutes: 0,
    note,
  }
  const r = router()
  r.sessions.push(s)
  if (r.sessions.length > 40) r.sessions = r.sessions.slice(-40)
  r.lastProvider = provider
  r.lastAt = s.startedAt
  return s
}

/** Elapsed minutes only count while the session is being touched. */
function beat(sessionId: string) {
  const r = router()
  const s = r.sessions.find((x) => x.id === sessionId)
  if (!s || s.endedAt) return null
  const now = Date.now()
  if (now - s.lastBeat <= IDLE_CAP_MS) s.lastBeat = now
  s.minutes = minutesOf(s)
  return s
}

function endSession(sessionId: string) {
  const r = router()
  const s = r.sessions.find((x) => x.id === sessionId)
  if (!s) throw new Error('session not found')
  if (!s.endedAt) {
    s.lastBeat = Math.min(Date.now(), s.lastBeat + IDLE_CAP_MS)
    s.endedAt = Date.now()
    s.minutes = minutesOf(s)
  }
  r.lastAt = Date.now()
  return s
}

function noteFallback(from: ProviderId, to: ProviderId, reason: FailReason) {
  router().lastFallback = { from, to, reason, at: Date.now() }
}

async function startRunCloud(note: string) {
  const c = runCloud()
  const list = await c.sandboxes.list({ name: NAME })
  const existing = list.find((s) => s.state === 'running') ?? list[0]
  const sandbox = existing
    ? existing.state === 'running'
      ? existing
      : await c.sandboxes.resume(existing.id)
    : await c.sandboxes.create({
        image: 'runcloud/desktop',
        name: NAME,
        cpu: 1,
        memory: 2048,
        timeoutSeconds: 3600,
        idlePauseSeconds: 900,
      })
  const desk = await c.sandboxes.desktop(sandbox.id, { viewOnly: false })
  const session = openSession('runcloud', note)
  return {
    provider: 'runcloud' as ProviderId,
    id: sandbox.id,
    sessionId: session.id,
    url: desk.url,
    expiresAt: desk.expiresAt,
    note,
  }
}

/**
 * Start a device session. Revyl first; on quota/rate-limit/timeout/session
 * failure the router falls back to run_cloud immediately.
 */
async function startSession() {
  if (quota().revyl.remaining > 0) {
    try {
      const r = await revylMcp('tools/list', {})
      const tools: string[] = Array.isArray(r.json?.result?.tools)
        ? r.json.result.tools.map((t: any) => String(t?.name))
        : []
      const session = openSession('revyl', 'revyl free tier')
      return {
        provider: 'revyl' as ProviderId,
        sessionId: session.id,
        tools,
        fallback: null,
        note: 'Revyl MCP session armed (free tier).',
      }
    } catch (e) {
      const err = e as Error & { reason?: FailReason }
      const reason = err.reason || 'session'
      if (reason === 'auth') {
        throw new Error(`Revyl auth failed: ${err.message}. Fix REVYL_API_KEY or add RUN_CLOUD_API_KEY.`)
      }
      noteFallback('revyl', 'runcloud', reason)
      if (!runCloudKey()) {
        throw new Error(
          `Revyl failed (${reason}: ${err.message}) and no Run Cloud key is set, so no device could start.`
        )
      }
      const started = await startRunCloud(`fallback from revyl (${reason})`)
      return { ...started, fallback: { from: 'revyl' as ProviderId, reason } }
    }
  }
  noteFallback('revyl', 'runcloud', 'quota')
  if (!runCloudKey()) {
    throw new Error('Revyl free minutes are used up and no Run Cloud key is set.')
  }
  const started = await startRunCloud('revyl quota exhausted')
  return { ...started, fallback: { from: 'revyl' as ProviderId, reason: 'quota' as FailReason } }
}

async function status() {
  const [revyl, runcloud, appetize] = await Promise.all([revylHealth(), runCloudHealth(), appetizeHealth()])
  const providers = [revyl, runcloud, appetize]
  const active = providers.find((p) => p.configured && p.reachable)?.id ?? null
  return {
    ok: true,
    active,
    providers,
    quota: quota(),
    order: ['revyl', 'runcloud', 'appetize'],
    policy: {
      primary: 'revyl',
      fallback: 'runcloud',
      fallbackOn: ['quota', 'rate_limit', 'timeout', 'session'],
      mcp: { revyl: REVYL_MCP, runcloud: RUNCLOUD_MCP },
      tracking: 'elapsed active minutes per session',
    },
    hitl: guardStatus(),
  }
}

export const Route = createFileRoute('/api/devices')({
  server: {
    handlers: {
      GET: async () => Response.json(await status(), { headers: { 'cache-control': 'no-store' } }),
      POST: async ({ request }) => {
        let body: Record<string, any> = {}
        try {
          body = await request.json()
        } catch {
          body = {}
        }
        const action = String(body['action'] || 'status')
        try {
          if (action === 'status' || action === 'test') {
            return Response.json(await status(), { headers: { 'cache-control': 'no-store' } })
          }
          if (action === 'quota') {
            return Response.json({ ok: true, quota: quota() })
          }
          if (action === 'reset-quota') {
            router().sessions = []
            router().lastFallback = null
            return Response.json({ ok: true, quota: quota() })
          }
          if (action === 'start') {
            return Response.json({ ok: true, ...(await startSession()), quota: quota() }, { status: 200 })
          }
          if (action === 'beat') {
            const s = beat(String(body['sessionId'] || ''))
            return Response.json({ ok: !!s, session: s, quota: quota() })
          }
          if (action === 'stop') {
            const sessionId = String(body['sessionId'] || '')
            const session = sessionId ? endSession(sessionId) : null
            const id = String(body['id'] || '')
            if (id && runCloudKey()) {
              try {
                await runCloud().sandboxes.pause(id)
              } catch {
                /* sandbox may already be paused */
              }
            }
            return Response.json({ ok: true, session, quota: quota() })
          }
          if (action === 'revyl-tools') {
            try {
              const r = await revylMcp('tools/list', {})
              return Response.json({ ok: true, result: r.json?.result ?? null })
            } catch (e) {
              const err = e as Error & { reason?: FailReason }
              return Response.json({ ok: false, reason: err.reason || 'session', error: err.message }, { status: 200 })
            }
          }
          if (action === 'guarded') {
            const kind = String(body['kind'] || 'submit')
            const approval = requireApproval(kind, body['hitlId'] ? String(body['hitlId']) : null)
            return Response.json({
              ok: true,
              kind,
              approval,
              detail: approval.bypassed
                ? 'Guard is disarmed, action passed without a checkpoint.'
                : 'Approved by a human, approval consumed once.',
            })
          }
          return Response.json({ ok: false, error: `unknown action: ${action}` }, { status: 400 })
        } catch (e) {
          const err = e as Error
          const isHitl = err.message.startsWith('HITL')
          return Response.json({ ok: false, error: err.message }, { status: isHitl ? 428 : 500 })
        }
      },
    },
  },
})
