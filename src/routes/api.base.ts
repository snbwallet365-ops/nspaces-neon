import { createFileRoute } from '@tanstack/react-router'
import { baseReady, listComments, listRecords, newId, putRecord, type BaseRecord } from '@/grok/lib/baseStore'
import { neonReady, sql } from '@/grok/lib/neon'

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
        // Neon is the primary permanent base.
        if (neonReady()) {
          const q = kind === 'comment'
            ? 'select id, target, body, author, created_at from comments where target = $1 order by created_at asc limit 200'
            : 'select id, ticket as id_alias, kind as type, title, detail, page, author, status, created_at from problem_reports order by created_at desc limit 200'
          const r = await sql(q, kind === 'comment' ? [target] : [])
          if (r.ok) return Response.json({ ok: true, base: 'neon', kind, count: r.rows.length, rows: r.rows })
        }

        if (!baseReady()) {
          return Response.json({ ok: false, base: 'device', rows: [], reason: 'Permanent base not bound on this deployment' }, { status: 200 })
        }
        const rows = kind === 'comment' && target ? await listComments(target) : await listRecords(kind)
        return Response.json({ ok: true, base: 'cloudflare-kv', kind, count: rows.length, rows })
      },
      POST: async ({ request }: any) => {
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
        // Neon first: one row per ticket or comment, readable forever.
        if (neonReady()) {
          const r = kind === 'comment'
            ? await sql('insert into comments (id, target, body, author) values ($1,$2,$3,$4)', [record.id, String(record.target), text, String(record.author ?? '')])
            : await sql(
                'insert into problem_reports (id, ticket, kind, title, detail, page, author) values ($1,$1,$2,$3,$4,$5,$6)',
                [record.id, String(body?.type ?? 'bug').slice(0, 24), text.slice(0, 160), text, String(body?.page ?? ''), String(record.author ?? '')]
              )
          if (r.ok) return Response.json({ ok: true, base: 'neon', record }, { status: 201 })
        }

        if (baseReady()) {
          await putRecord(record)
          return Response.json({ ok: true, base: 'cloudflare-kv', record }, { status: 201 })
        }
        return Response.json({ ok: false, base: 'device', reason: 'No permanent base available' }, { status: 503 })
      },
    },
  },
})
