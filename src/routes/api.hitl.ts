import { createFileRoute } from '@tanstack/react-router'
import {
  decideCheckpoint,
  guardStatus,
  listCheckpoints,
  requestCheckpoint,
  setArmed,
  HITL_KINDS,
} from '@/lib/hitlServer'

/**
 * Human-in-the-loop checkpoints.
 *
 * GET  → guard status + recent checkpoints
 * POST → arm | disarm | request | approve | deny | status
 */
export const Route = createFileRoute('/api/hitl')({
  server: {
    handlers: {
      GET: async () =>
        Response.json(
          { ok: true, ...guardStatus(), kinds: HITL_KINDS, checkpoints: listCheckpoints(true) },
          { headers: { 'cache-control': 'no-store' } }
        ),
      POST: async ({ request }) => {
        let body: Record<string, any> = {}
        try {
          body = await request.json()
        } catch {
          body = {}
        }
        const action = String(body['action'] || 'status')
        try {
          if (action === 'status') {
            return Response.json({ ok: true, ...guardStatus(), checkpoints: listCheckpoints(true) })
          }
          if (action === 'arm') {
            return Response.json({ ok: true, ...setArmed(true) })
          }
          if (action === 'disarm') {
            return Response.json({ ok: true, ...setArmed(false) })
          }
          if (action === 'request') {
            const cp = requestCheckpoint({
              kind: String(body['kind'] || 'submit'),
              summary: String(body['summary'] || ''),
              target: String(body['target'] || ''),
              payload: typeof body['payload'] === 'object' ? body['payload'] : undefined,
            })
            return Response.json({ ok: true, checkpoint: cp, ...guardStatus() })
          }
          if (action === 'approve' || action === 'deny') {
            const cp = decideCheckpoint(String(body['id'] || ''), action === 'approve', String(body['by'] || 'owner'))
            return Response.json({ ok: true, checkpoint: cp, ...guardStatus() })
          }
          return Response.json({ ok: false, error: `unknown action: ${action}` }, { status: 400 })
        } catch (e) {
          return Response.json({ ok: false, error: (e as Error).message }, { status: 400 })
        }
      },
    },
  },
})
