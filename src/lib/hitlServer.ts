/**
 * Human-in-the-loop guard (server only).
 *
 * Any action that leaves the workspace and can change something outside it —
 * an external form submit, a payment, an OTP or CAPTCHA, or a message to a
 * client — must pass through here first. A checkpoint is requested, a human
 * approves it, and only then can the caller consume the approval once.
 *
 * Nothing here touches the network. It is a gate, not an executor.
 */

export type CheckpointKind = 'submit' | 'payment' | 'otp' | 'captcha' | 'message' | 'delete' | 'publish'

export interface Checkpoint {
  id: string
  kind: CheckpointKind
  summary: string
  target: string
  payload?: Record<string, unknown>
  status: 'pending' | 'approved' | 'denied' | 'consumed' | 'expired'
  createdAt: number
  decidedAt: number | null
  expiresAt: number
  decidedBy: string | null
}

interface GuardState {
  armed: boolean
  checkpoints: Checkpoint[]
  lastDecision: { id: string; status: string; at: number } | null
}

const TTL_MS = 10 * 60 * 1000
const MAX_KEPT = 60

const globalForGuard = globalThis as typeof globalThis & { __nspacesHitlGuard?: GuardState }

function state(): GuardState {
  if (!globalForGuard.__nspacesHitlGuard) {
    globalForGuard.__nspacesHitlGuard = { armed: true, checkpoints: [], lastDecision: null }
  }
  return globalForGuard.__nspacesHitlGuard
}

function sweep() {
  const s = state()
  const now = Date.now()
  for (const c of s.checkpoints) {
    if ((c.status === 'pending' || c.status === 'approved') && c.expiresAt <= now) c.status = 'expired'
  }
  if (s.checkpoints.length > MAX_KEPT) s.checkpoints = s.checkpoints.slice(-MAX_KEPT)
}

function id(): string {
  return 'hitl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

export const HITL_KINDS: CheckpointKind[] = ['submit', 'payment', 'otp', 'captcha', 'message', 'delete', 'publish']

export function isGuarded(kind: string): kind is CheckpointKind {
  return (HITL_KINDS as string[]).includes(kind)
}

export function guardStatus() {
  sweep()
  const s = state()
  return {
    armed: s.armed,
    pending: s.checkpoints.filter((c) => c.status === 'pending').length,
    approved: s.checkpoints.filter((c) => c.status === 'approved').length,
    total: s.checkpoints.length,
    lastDecision: s.lastDecision,
  }
}

export function listCheckpoints(includeSettled = true) {
  sweep()
  const s = state()
  const items = includeSettled ? s.checkpoints : s.checkpoints.filter((c) => c.status === 'pending')
  return items.slice(-30).reverse()
}

export function setArmed(armed: boolean) {
  state().armed = armed
  return guardStatus()
}

export function requestCheckpoint(input: {
  kind: string
  summary: string
  target?: string
  payload?: Record<string, unknown>
}): Checkpoint {
  sweep()
  const kind = String(input.kind || 'submit')
  const cp: Checkpoint = {
    id: id(),
    kind: (isGuarded(kind) ? kind : 'submit') as CheckpointKind,
    summary: String(input.summary || 'External action').slice(0, 400),
    target: String(input.target || '').slice(0, 400),
    payload: input.payload,
    status: 'pending',
    createdAt: Date.now(),
    decidedAt: null,
    expiresAt: Date.now() + TTL_MS,
    decidedBy: null,
  }
  state().checkpoints.push(cp)
  sweep()
  return cp
}

export function decideCheckpoint(checkpointId: string, approve: boolean, by = 'owner') {
  sweep()
  const s = state()
  const cp = s.checkpoints.find((c) => c.id === checkpointId)
  if (!cp) throw new Error('checkpoint not found')
  if (cp.status !== 'pending') throw new Error(`checkpoint already ${cp.status}`)
  cp.status = approve ? 'approved' : 'denied'
  cp.decidedAt = Date.now()
  cp.decidedBy = by
  s.lastDecision = { id: cp.id, status: cp.status, at: cp.decidedAt }
  return cp
}

/**
 * Consume an approval. Throws unless a human approved this exact checkpoint
 * and it has not expired or been used already.
 */
export function consumeCheckpoint(checkpointId: string, kind: string) {
  sweep()
  const cp = state().checkpoints.find((c) => c.id === checkpointId)
  if (!cp) throw new Error('HITL: no approval found for this action')
  if (cp.kind !== kind) throw new Error(`HITL: approval is for ${cp.kind}, not ${kind}`)
  if (cp.status === 'consumed') throw new Error('HITL: this approval was already used')
  if (cp.status === 'expired') throw new Error('HITL: approval expired, ask the owner again')
  if (cp.status === 'denied') throw new Error('HITL: the owner denied this action')
  if (cp.status !== 'approved') throw new Error('HITL: waiting for human approval')
  cp.status = 'consumed'
  return cp
}

/**
 * Gate used by device/browser routes: if the guard is armed, the caller must
 * present an approved checkpoint id; when it is disarmed the action passes.
 */
export function requireApproval(kind: string, checkpointId?: string | null) {
  if (!state().armed) return { bypassed: true }
  if (!isGuarded(kind)) return { bypassed: true }
  if (!checkpointId) {
    throw new Error(`HITL: ${kind} needs human approval. Request a checkpoint first.`)
  }
  const cp = consumeCheckpoint(String(checkpointId), kind)
  return { bypassed: false, checkpoint: cp }
}
