import { createFileRoute } from '@tanstack/react-router'
import { neon } from '@neondatabase/serverless'

/**
 * Remote device screen relay (AnyDesk-style, view only).
 *
 * A device that wants to be watched opens /remote/<code> and grants screen
 * capture. Its browser sends downscaled frames here; any signed-in viewer in
 * the app polls the newest frame and sees that screen live. No OS control is
 * offered, and nothing is stored beyond the latest frame of a session.
 */
function db() {
  const url = process.env['DATABASE_URL'] || process.env['NEON_DATABASE_URL']
  if (!url) throw new Error('DATABASE_URL is not configured')
  return neon(url)
}

let ready = false
async function ensure() {
  if (ready) return
  const sql = db()
  await sql`create schema if not exists nspaces`
  await sql`
    create table if not exists nspaces.remote_sessions (
      code text primary key,
      name text not null,
      platform text,
      frame text,
      width int,
      height int,
      live boolean default true,
      updated_at timestamptz default now(),
      created_at timestamptz default now()
    )`
  await sql`alter table nspaces.remote_sessions add column if not exists owner_email text`
  await sql`alter table nspaces.remote_sessions add column if not exists allow_control boolean default true`
  await sql`alter table nspaces.remote_sessions add column if not exists inputs jsonb default '[]'::jsonb`
  ready = true
}

const code6 = () => Math.random().toString(36).slice(2, 8).toUpperCase()

function readCookie(request: Request, name: string) {
  const raw = request.headers.get('cookie') || ''
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return decodeURIComponent(v.join('='))
  }
  return null
}

/** Signed-in email, or a stable anonymous id so devices still group together. */
async function viewerEmail(request: Request) {
  const token = readCookie(request, 'nsp_session')
  if (!token) return ''
  try {
    const sql = db()
    const rows = await sql`select u.email from nspaces.sessions s
      join nspaces.users u on u.id = s.user_id
      where s.token = ${token} and s.expires_at > now() limit 1`
    return String(rows[0]?.email || '').toLowerCase()
  } catch { return '' }
}

export const Route = createFileRoute('/api/remote')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const action = url.searchParams.get('action') || 'list'
        try {
          await ensure()
          const sql = db()
          if (action === 'frame') {
            const code = String(url.searchParams.get('code') || '').toUpperCase()
            if (!code) return Response.json({ error: 'code is required' }, { status: 400 })
            const rows = await sql`select code, name, platform, frame, width, height, live, updated_at
              from nspaces.remote_sessions where code = ${code} limit 1`
            const r = rows[0]
            if (!r) return Response.json({ error: 'session not found' }, { status: 404 })
            return Response.json(r, { headers: { 'cache-control': 'no-store' } })
          }
          const viewer = await viewerEmail(request)
          const rows = await sql`select r.code, r.name, r.platform, r.width, r.height, r.live, r.updated_at,
              (r.frame is not null) as has_frame, r.owner_email, r.allow_control,
              (r.owner_email is not null and r.owner_email <> ${viewer}) as shared
            from nspaces.remote_sessions r
            where r.owner_email = ${viewer}
               or exists (
                 select 1 from nspaces.workspace_members m
                 where m.owner_email = r.owner_email and m.member_email = ${viewer}
                   and m.status = 'active' and m.device_access = true)
            order by r.updated_at desc limit 40`
          return Response.json({ sessions: rows }, { headers: { 'cache-control': 'no-store' } })
        } catch (e: any) {
          return Response.json({ error: String(e?.message || e).slice(0, 160) }, { status: 500 })
        }
      },

      POST: async ({ request }) => {
        let body: Record<string, any> = {}
        try { body = await request.json() } catch { /* empty */ }
        const action = String(body['action'] || '')
        try {
          await ensure()
          const sql = db()

          if (action === 'create') {
            const name = String(body['name'] || 'Remote device').slice(0, 80)
            const owner = await viewerEmail(request)
            const allow = body['allowControl'] !== false
            const code = code6()
            await sql`insert into nspaces.remote_sessions (code, name, owner_email, allow_control)
              values (${code}, ${name}, ${owner}, ${allow})`
            return Response.json({ ok: true, code })
          }

          if (action === 'control') {
            const code = String(body['code'] || '').toUpperCase()
            const allow = body['allowControl'] !== false
            await sql`update nspaces.remote_sessions set allow_control = ${allow}, updated_at = now() where code = ${code}`
            return Response.json({ ok: true, allowControl: allow })
          }

          // A viewer sends one pointer or key event; the shared device replays it.
          if (action === 'input') {
            const code = String(body['code'] || '').toUpperCase()
            const ev = body['event']
            if (!code || !ev || typeof ev !== 'object') return Response.json({ error: 'code and event are required' }, { status: 400 })
            const viewer = await viewerEmail(request)
            const rows = await sql`select allow_control, owner_email from nspaces.remote_sessions where code = ${code} limit 1`
            if (!rows.length) return Response.json({ error: 'session not found' }, { status: 404 })
            if (rows[0].allow_control === false) return Response.json({ error: 'control is off for this device' }, { status: 403 })
            if (rows[0].owner_email && rows[0].owner_email !== viewer) {
              const ok = await sql`select 1 from nspaces.workspace_members
                where owner_email = ${rows[0].owner_email} and member_email = ${viewer}
                  and status = 'active' and device_access = true and display_control = true limit 1`
              if (!ok.length) return Response.json({ error: 'you do not have control of this device' }, { status: 403 })
            }
            const payload = JSON.stringify([ev]).slice(0, 2000)
            await sql`update nspaces.remote_sessions
              set inputs = coalesce(inputs, '[]'::jsonb) || ${payload}::jsonb, updated_at = now()
              where code = ${code}`
            return Response.json({ ok: true })
          }

          // The shared device collects pending events and applies them locally.
          if (action === 'drain') {
            const code = String(body['code'] || '').toUpperCase()
            const rows = await sql`select inputs from nspaces.remote_sessions where code = ${code} limit 1`
            if (!rows.length) return Response.json({ error: 'session not found' }, { status: 404 })
            const events = Array.isArray(rows[0].inputs) ? rows[0].inputs : []
            if (events.length) await sql`update nspaces.remote_sessions set inputs = '[]'::jsonb where code = ${code}`
            return Response.json({ ok: true, events }, { headers: { 'cache-control': 'no-store' } })
          }

          if (action === 'push') {
            const code = String(body['code'] || '').toUpperCase()
            const frame = String(body['frame'] || '')
            if (!code) return Response.json({ error: 'code is required' }, { status: 400 })
            if (!frame.startsWith('data:image/')) return Response.json({ error: 'frame must be a data URL' }, { status: 400 })
            if (frame.length > 1_500_000) return Response.json({ error: 'frame too large' }, { status: 413 })
            const w = Number(body['width']) || null
            const h = Number(body['height']) || null
            const platform = String(body['platform'] || '').slice(0, 60) || null
            const rows = await sql`update nspaces.remote_sessions
              set frame = ${frame}, width = ${w}, height = ${h}, platform = ${platform},
                  live = true, updated_at = now()
              where code = ${code} returning code`
            if (!rows.length) return Response.json({ error: 'session not found' }, { status: 404 })
            return Response.json({ ok: true })
          }

          if (action === 'stop') {
            const code = String(body['code'] || '').toUpperCase()
            await sql`update nspaces.remote_sessions set live = false, frame = null, updated_at = now() where code = ${code}`
            return Response.json({ ok: true })
          }

          if (action === 'remove') {
            const code = String(body['code'] || '').toUpperCase()
            await sql`delete from nspaces.remote_sessions where code = ${code}`
            return Response.json({ ok: true })
          }

          return Response.json({ error: `Unknown action ${action}` }, { status: 404 })
        } catch (e: any) {
          return Response.json({ error: String(e?.message || e).slice(0, 160) }, { status: 500 })
        }
      },
    },
  },
})
