import { createFileRoute } from '@tanstack/react-router'
import { neon } from '@neondatabase/serverless'

/**
 * People & access for the workspace ("My stuff").
 *
 * The signed-in owner adds teammates by email (e.g. shakil@visahobe.com), gives
 * them co-admin rights, picks which areas they may see, and decides whether they
 * may open and control the owner's devices. Everything is stored in Neon so it
 * is real time across tabs, browsers and devices, and a teammate who signs in
 * with that email lands in the same workspace.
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
    create table if not exists nspaces.workspace_members (
      id bigserial primary key,
      owner_email text not null,
      member_email text not null,
      name text,
      role text not null default 'co_admin',
      areas jsonb not null default '[]'::jsonb,
      device_access boolean not null default true,
      display_control boolean not null default true,
      status text not null default 'active',
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (owner_email, member_email)
    )`
  ready = true
}

const ALL_AREAS = [
  'agents', 'build', 'repos', 'skills', 'drive', 'browser', 'remote', 'brain',
  'automations', 'routines', 'connections', 'settings',
]

function readCookie(request: Request, name: string) {
  const raw = request.headers.get('cookie') || ''
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return decodeURIComponent(v.join('='))
  }
  return null
}

async function me(request: Request) {
  const token = readCookie(request, 'nsp_session')
  if (!token) return null
  const sql = db()
  const rows = await sql`select u.id, u.email, u.name, u.role
    from nspaces.sessions s join nspaces.users u on u.id = s.user_id
    where s.token = ${token} and s.expires_at > now() limit 1`
  return rows[0] ?? null
}

const clean = (v: unknown) => String(v ?? '').trim().toLowerCase()
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)

export const Route = createFileRoute('/api/members')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await ensure()
          const user = await me(request)
          if (!user) return Response.json({ error: 'sign in first' }, { status: 401 })
          const sql = db()
          const owner = clean(user.email)
          const team = await sql`select id, owner_email, member_email, name, role, areas,
              device_access, display_control, status, updated_at
            from nspaces.workspace_members where owner_email = ${owner} order by created_at asc`
          const shared = await sql`select id, owner_email, member_email, name, role, areas,
              device_access, display_control, status, updated_at
            from nspaces.workspace_members where member_email = ${owner} and status = 'active'
            order by created_at asc`
          return Response.json(
            { ok: true, me: { email: owner, name: user.name }, team, shared, allAreas: ALL_AREAS, at: new Date().toISOString() },
            { headers: { 'cache-control': 'no-store' } },
          )
        } catch (e: any) {
          return Response.json({ error: String(e?.message || e).slice(0, 160) }, { status: 500 })
        }
      },

      POST: async ({ request }) => {
        let body: Record<string, any> = {}
        try { body = await request.json() } catch { /* empty */ }
        const action = String(body['action'] || 'list')
        try {
          await ensure()
          const user = await me(request)
          if (!user) return Response.json({ error: 'sign in first' }, { status: 401 })
          const sql = db()
          const owner = clean(user.email)

          if (action === 'add') {
            const email = clean(body['email'])
            if (!isEmail(email)) return Response.json({ error: 'A valid email is required' }, { status: 400 })
            if (email === owner) return Response.json({ error: 'That is your own email' }, { status: 400 })
            const name = String(body['name'] || email.split('@')[0]).slice(0, 60)
            const role = ['co_admin', 'sub_admin', 'viewer'].includes(String(body['role'])) ? String(body['role']) : 'co_admin'
            const areas = Array.isArray(body['areas']) && body['areas'].length
              ? body['areas'].filter((a: string) => ALL_AREAS.includes(a))
              : ALL_AREAS
            const device = body['deviceAccess'] !== false
            const display = body['displayControl'] !== false
            const rows = await sql`insert into nspaces.workspace_members
                (owner_email, member_email, name, role, areas, device_access, display_control)
              values (${owner}, ${email}, ${name}, ${role}, ${JSON.stringify(areas)}::jsonb, ${device}, ${display})
              on conflict (owner_email, member_email) do update
                set name = excluded.name, role = excluded.role, areas = excluded.areas,
                    device_access = excluded.device_access, display_control = excluded.display_control,
                    status = 'active', updated_at = now()
              returning id, owner_email, member_email, name, role, areas, device_access, display_control, status, updated_at`
            return Response.json({ ok: true, member: rows[0] })
          }

          if (action === 'update') {
            const id = Number(body['id'])
            if (!id) return Response.json({ error: 'id is required' }, { status: 400 })
            const rows = await sql`update nspaces.workspace_members set
                role = coalesce(${body['role'] ?? null}, role),
                areas = coalesce(${body['areas'] ? JSON.stringify(body['areas']) : null}::jsonb, areas),
                device_access = coalesce(${typeof body['deviceAccess'] === 'boolean' ? body['deviceAccess'] : null}, device_access),
                display_control = coalesce(${typeof body['displayControl'] === 'boolean' ? body['displayControl'] : null}, display_control),
                status = coalesce(${body['status'] ?? null}, status),
                updated_at = now()
              where id = ${id} and owner_email = ${owner}
              returning id, owner_email, member_email, name, role, areas, device_access, display_control, status, updated_at`
            if (!rows.length) return Response.json({ error: 'member not found' }, { status: 404 })
            return Response.json({ ok: true, member: rows[0] })
          }

          if (action === 'remove') {
            const id = Number(body['id'])
            if (!id) return Response.json({ error: 'id is required' }, { status: 400 })
            await sql`delete from nspaces.workspace_members where id = ${id} and owner_email = ${owner}`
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
