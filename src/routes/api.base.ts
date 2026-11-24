import { createFileRoute } from '@tanstack/react-router'
import { baseReady, listComments, listRecords, newId, putRecord, type BaseRecord } from '@/grok/lib/baseStore'

/**
 * Permanent base API: problem reports and comment threads.
 *
 * GET  /api/base?kind=report            -> every report, newest first
 * GET  /api/base?kind=comment&target=x  -> the thread on one case or ticket
 * POST /api/base                        -> { kind, ...fields }
 */
export const Route = createFileRoute('/api/base')({
  server: {
    handlers: {
      GET: async ({ request }: any) => {
        const url = new URL(request.url)
        const kind = (url.searchParams.get('kind') || 'report') as BaseRecord['kind']
        const target = url.searchParams.get('target') || ''
        if (!baseReady()) {
          return Response.json({ ok: false, base: 'device', rows: [], reason: 'Permanent base not bound on this deployment' }, { status: 200 })
        }
        const rows = kind === 'comment' && target ? await listComments(target) : await listRecords(kind)
        return Response.json({ ok: true, base: 'cloudflare-kv', kind, count: rows.length, rows })
      },
      POST: async ({ request }: any) => {
        if (!baseReady()) {
          return Response.json({ ok: false, base: 'device', reason: 'Permanent base not bound on this deployment' }, { status: 503 })
        }
        let body: any
        try {
          body = await request.json()
        } catch {
          return Response.json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
        }
        const kind = body?.kind === 'comment' ? 'comment' : 'report'
        const text = String(body?.body ?? body?.detail ?? '').trim()
        if (!text) return Response.json({ ok: false, error: 'Empty message' }, { status: 400 })
        if (text.length > 4000) return Response.json({ ok: false, error: 'Too long' }, { status: 400 })
        if (kind === 'comment' && !String(body?.target ?? '').trim()) {
          return Response.json({ ok: false, error: 'Missing target' }, { status: 400 })
        }

        const record: BaseRecord = {
          id: newId(kind === 'report' ? 'RPT' : 'CMT'),
          kind,
          created_at: new Date().toISOString(),
          author: String(body?.author ?? 'Applicant').slice(0, 80),
          target: body?.target ? String(body.target).slice(0, 80) : undefined,
          body: text,
          type: kind === 'report' ? String(body?.type ?? 'bug').slice(0, 24) : undefined,
          status: kind === 'report' ? 'open' : undefined,
          page: body?.page ? String(body.page).slice(0, 200) : undefined,
        }
        await putRecord(record)
        return Response.json({ ok: true, base: 'cloudflare-kv', record }, { status: 201 })
      },
    },
  },
})
