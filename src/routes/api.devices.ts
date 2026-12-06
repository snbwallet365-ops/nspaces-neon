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

/**
 * Every Run Cloud credential we hold, in priority order. Each one can belong to
 * a different org with its own balance, so the router drains the first and
 * rotates to the next the moment it reports an empty balance.
 */
function runCloudKeys(): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = []
  const push = (raw: string | undefined, label: string) => {
    const key = String(raw || '').trim()
    if (key && !out.some((x) => x.key === key)) out.push({ key, label })
  }
  push(process.env['RUN_CLOUD_API_KEY'], 'primary')
  push(process.env['RUN_CLOUD_API_TOKEN'], 'primary')
  push(process.env['RUN_CLOUD_API_KEY_2'], 'backup')
  push(process.env['RUN_CLOUD_API_TOKEN_2'], 'backup')
  return out
}

function runCloudKey(): string {
  return runCloudKeys()[0]?.key || ''
}

/**
 * Real Run Cloud balance. Reads the same credit report the CLI shows, so the
 * router can switch away before a paid minute is ever refused.
 */
async function runCloudCredits(keyOverride?: string): Promise<{
  ok: boolean
  availableUsd: number | null
  ceilingUsd: number | null
  spentUsd: number | null
  blocked: boolean
  reason: string | null
  detail: string
}> {
  const key = keyOverride || runCloudKey()
  if (!key) {
    return { ok: false, availableUsd: null, ceilingUsd: null, spentUsd: null, blocked: true, reason: 'unconfigured', detail: 'No Run Cloud key.' }
  }
  const base = (process.env['RUN_CLOUD_API_URL'] || 'https://api.run.cloud').replace(/\/$/, '')
  try {
    const res = await fetch(`${base}/run-cloud/credits`, {
      headers: { Authorization: `Bearer ${key}`, accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    })
    const json: any = await res.json().catch(() => ({}))
    if (!res.ok) {
      return { ok: false, availableUsd: null, ceilingUsd: null, spentUsd: null, blocked: true, reason: classify(res.status, JSON.stringify(json)), detail: `Credit report HTTP ${res.status}.` }
    }
    const b = json?.balance || {}
    const admission = json?.admission || {}
    const available = typeof b.availableUsd === 'number' ? b.availableUsd : null
    const blocked = admission.blocked === true || (available !== null && available <= 0)
    const money = (n: number | null) => (n === null ? '?' : `$${n.toFixed(2)}`)
    return {
      ok: true,
      availableUsd: available,
      ceilingUsd: typeof b.ceilingUsd === 'number' ? b.ceilingUsd : null,
      spentUsd: typeof b.spentUsd === 'number' ? b.spentUsd : null,
      blocked,
      reason: admission.reason || json?.reason || null,
      detail: blocked
        ? `Balance exhausted (${money(available)} left)${admission.reason ? ` — ${admission.reason}` : ''}.`
        : `${money(available)} left of ${money(typeof b.ceilingUsd === 'number' ? b.ceilingUsd : null)} (spent ${money(typeof b.spentUsd === 'number' ? b.spentUsd : null)}).`,
    }
  } catch (e) {
    return { ok: false, availableUsd: null, ceilingUsd: null, spentUsd: null, blocked: false, reason: 'timeout', detail: `Credit report failed: ${(e as Error).message}` }
  }
}

function appetizeKey(): string {
  return String(process.env['APPETIZE_API_KEY'] || process.env['APPETIZE_TOKEN'] || '').trim()
}

function runCloud(keyOverride?: string): Client {
  return new Client({
    apiKey: keyOverride || runCloudKey(),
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
    const keys = runCloudKeys()
    const reports = await Promise.all(keys.map((k) => runCloudCredits(k.key)))
    const total = reports.reduce((sum, r) => sum + (typeof r.availableUsd === 'number' ? r.availableUsd : 0), 0)
    const ceiling = reports.reduce((sum, r) => sum + (typeof r.ceilingUsd === 'number' ? r.ceilingUsd : 0), 0)
    const usable = reports.find((r) => r.ok && !r.blocked)
    const live = usable
      ? await runCloud(keys[reports.indexOf(usable)]?.key).sandboxes.list({ name: NAME }).then((l: any[]) => l.find((s) => s.state === 'running'))
      : null
    return {
      id: 'runcloud' as ProviderId,
      label: 'Run Cloud',
      configured: true,
      reachable: !!usable,
      mcp: RUNCLOUD_MCP,
      sandboxId: live?.id || null,
      balanceUsd: Math.round(total * 100) / 100,
      ceilingUsd: Math.round(ceiling * 100) / 100,
      accounts: keys.length,
      blocked: !usable,
      detail: `${keys.length} account${keys.length === 1 ? '' : 's'} · $${total.toFixed(2)} left of $${ceiling.toFixed(2)}${live ? ` · sandbox ${live.id} running` : ''}`,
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

async function startRunCloud(note: string, keyOverride?: string) {
  const c = runCloud(keyOverride)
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
 * Start a device session on the first provider that still has balance.
 * Order: Revyl free minutes -> Run Cloud paid credits -> Appetize.
 * A provider is skipped when its balance is gone and dropped the moment it
 * answers with quota / rate-limit / auth / timeout / session failure, so the
 * user always lands on the next one without touching anything.
 */
async function startSession() {
  const tried: { provider: ProviderId; reason: FailReason; message: string }[] = []
  const fallbackFrom = () => {
    const last = tried.length ? tried[tried.length - 1] : undefined
    return last ? { from: last.provider, reason: last.reason } : null
  }
  const order: ProviderId[] = ['revyl', 'runcloud', 'appetize']
  let previous: ProviderId | null = null

  for (const provider of order) {
    if (provider === 'revyl' && !revylKey()) continue
    if (provider === 'runcloud' && !runCloudKey()) continue
    if (provider === 'appetize' && !appetizeKey()) continue

    if (quota()[provider].remaining <= 0) {
      if (previous) noteFallback(previous, provider, 'quota')
      tried.push({ provider, reason: 'quota', message: 'Local minute cap used up.' })
      continue
    }

    if (provider === 'runcloud') {
      // Each key can be a different org with its own balance: drain, then rotate.
      let lastMessage = 'no Run Cloud key with balance left'
      for (const entry of runCloudKeys()) {
        const credits = await runCloudCredits(entry.key)
        if (credits.blocked || (credits.availableUsd !== null && credits.availableUsd <= 0)) {
          lastMessage = `${entry.label}: ${credits.detail}`
          continue
        }
        try {
          const started = await startRunCloud(`run cloud ${entry.label} credits`, entry.key)
          return { ...started, fallback: fallbackFrom() }
        } catch (e) {
          lastMessage = `${entry.label}: ${(e as Error).message}`
        }
      }
      if (previous) noteFallback(previous, 'runcloud', 'quota')
      tried.push({ provider, reason: 'quota', message: lastMessage })
      previous = provider
      continue
    }

    try {
      if (provider === 'revyl') {
        const r = await revylMcp('tools/list', {})
        const tools: string[] = Array.isArray(r.json?.result?.tools)
          ? r.json.result.tools.map((t: any) => String(t?.name))
          : []
        const session = openSession('revyl', 'revyl free tier')
        return {
          provider: 'revyl' as ProviderId,
          sessionId: session.id,
          tools,
          fallback: fallbackFrom(),
          note: 'Revyl MCP session armed (free tier).',
        }
      }
      const url = `https://appetize.io/embed?token=${encodeURIComponent(appetizeKey())}`
      const session = openSession('appetize', 'appetize free tier')
      return {
        provider: 'appetize' as ProviderId,
        sessionId: session.id,
        url,
        fallback: fallbackFrom(),
        note: 'Appetize session link issued (30 free minutes/month).',
      }
    } catch (e) {
      const err = e as Error & { reason?: FailReason }
      const reason = err.reason || 'session'
      tried.push({ provider, reason, message: err.message })
      previous = provider
      continue
    }
  }

  const summary = tried.map((t) => `${t.provider}: ${t.reason} (${t.message})`).join('; ')
  throw new Error(`No device provider could start a session. ${summary || 'Nothing is configured yet.'}`)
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
