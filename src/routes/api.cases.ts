import { createFileRoute } from '@tanstack/react-router'
import { neonReady, sql } from '@/grok/lib/neon'

/**
 * Visa cases on the permanent base.
 *
 * GET   /api/cases            -> every case, newest first
 * POST  /api/cases            -> create one case
 * PATCH /api/cases            -> { id, status } moves a case along
 *
 * Cases are operational records, so they live in Neon rather than on the device:
 * the same case opens on a phone and a desktop, and survives a redeploy.
 */
export const Route = createFileRoute('/api/cases')({
  server: {
    handlers: {
      GET: async () => {
        if (!neonReady()) return Response.json({ ok: false, base: 'device', rows: [] })
        const r = await sql(
          'select id, user_id, title, country, visa_type, description, status, created_at from cases order by created_at desc limit 500'
        )
        if (!r.ok) return Response.json({ ok: false, base: 'neon', error: r.error, rows: [] }, { status: 200 })
        return Response.json({ ok: true, base: 'neon', count: r.rows.length, rows: r.rows })
      },
      POST: async ({ request }: any) => {
        if (!neonReady()) return Response.json({ ok: false, error: 'No permanent base' }, { status: 503 })
        let body: any
        try {
          body = await request.json()
        } catch {
          return Response.json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
        }
        const title = String(body?.title ?? '').trim()
        const country = String(body?.country ?? '').trim()
        if (!title || !country) return Response.json({ ok: false, error: 'title and country are required' }, { status: 400 })

        const id = String(body?.id ?? crypto.randomUUID())
        const r = await sql(
          `insert into cases (id, user_id, title, country, visa_type, description, status)
           values ($1,$2,$3,$4,$5,$6,$7)
           on conflict (id) do nothing
           returning id, title, country, visa_type, description, status, created_at`,
          [
            id,
            body?.user_id ? String(body.user_id) : null,
            title.slice(0, 200),
            country.slice(0, 80),
            body?.visa_type ? String(body.visa_type).slice(0, 80) : 'Tourist',
            body?.description ? String(body.description).slice(0, 2000) : null,
            String(body?.status ?? 'new').slice(0, 32),
          ]
        )
        if (!r.ok) return Response.json({ ok: false, error: r.error }, { status: 500 })
        return Response.json({ ok: true, base: 'neon', row: r.rows[0] ?? { id } }, { status: 201 })
      },
      PATCH: async ({ request }: any) => {
        if (!neonReady()) return Response.json({ ok: false, error: 'No permanent base' }, { status: 503 })
        let body: any
        try {
          body = await request.json()
        } catch {
          return Response.json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
        }
        const id = String(body?.id ?? '').trim()
        const status = String(body?.status ?? '').trim()
        const allowed = ['new', 'under_review', 'documents_needed', 'ready_to_submit', 'approved', 'rejected']
        if (!id || !allowed.includes(status)) {
          return Response.json({ ok: false, error: 'id and a valid status are required' }, { status: 400 })
        }
        const r = await sql('update cases set status = $2, updated_at = now() where id = $1 returning id, status', [id, status])
        if (!r.ok) return Response.json({ ok: false, error: r.error }, { status: 500 })
        return Response.json({ ok: true, base: 'neon', row: r.rows[0] ?? null })
      },
    },
  },
})
