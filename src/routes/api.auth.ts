import { createFileRoute } from '@tanstack/react-router'
import { neon } from '@neondatabase/serverless'
import { randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(_scrypt) as (p: string, s: string, k: number) => Promise<Buffer>

/** Neon is the only datastore: users and sessions live in the nspaces schema. */
function db() {
  const url = process.env['DATABASE_URL'] || process.env['NEON_DATABASE_URL'] || process.env['POSTGRES_URL']
  if (!url) throw new Error('DATABASE_URL is not configured')
  return neon(url)
}

/** The workspace is password-gated; this is the one key the owner shares. */
const ACCESS_PASSWORD = String(process.env['ACCESS_PASSWORD'] || 'VisaHOBe1323@')
const OWNER_EMAIL = String(process.env['OWNER_EMAIL'] || 'snbwallet365@gmail.com').toLowerCase()
const OWNER_NAME = String(process.env['OWNER_NAME'] || 'Shariyar Nasim')

/** Create the schema and tables on first use so a fresh database just works. */
async function ensureSchema(sql: any) {
  await sql`create schema if not exists nspaces`
  await sql`create table if not exists nspaces.users (
    id bigserial primary key,
    email text unique not null,
    password_hash text not null,
    name text,
    role text not null default 'client',
    created_at timestamptz not null default now()
  )`
  await sql`create table if not exists nspaces.sessions (
    token text primary key,
    user_id bigint not null references nspaces.users(id) on delete cascade,
    expires_at timestamptz not null,
    created_at timestamptz not null default now()
  )`
}

async function hash(password: string) {
  const salt = randomBytes(16).toString('hex')
  const key = await scrypt(password, salt, 64)
  return `${salt}:${key.toString('hex')}`
}

async function verify(password: string, stored: string) {
  const [salt, key] = String(stored).split(':')
  if (!salt || !key) return false
  const derived = await scrypt(password, salt, 64)
  const known = Buffer.from(key, 'hex')
  return known.length === derived.length && timingSafeEqual(known, derived)
}

const COOKIE = 'nsp_session'

function readCookie(request: Request, name: string) {
  const raw = request.headers.get('cookie') || ''
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return decodeURIComponent(v.join('='))
  }
  return null
}

const publicUser = (u: any) => ({ id: u.id, email: u.email, name: u.name, role: u.role })

async function userFromToken(token: string | null) {
  if (!token) return null
  const sql = db()
  const rows = await sql`select u.id, u.email, u.name, u.role
    from nspaces.sessions s join nspaces.users u on u.id = s.user_id
    where s.token = ${token} and s.expires_at > now() limit 1`
  return rows[0] ?? null
}

export const Route = createFileRoute('/api/auth')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json().catch(() => ({}))) as Record<string, any>
          const action = String(body['action'] || 'session')
          const sql = db()
          await ensureSchema(sql)

          if (action === 'session') {
            const user = await userFromToken(readCookie(request, COOKIE))
            return Response.json({ ok: true, user: user ? publicUser(user) : null })
          }

          if (action === 'gate') {
            const password = String(body['password'] || '')
            if (!password) return Response.json({ ok: false, error: 'Enter the access password.' }, { status: 400 })
            if (password !== ACCESS_PASSWORD) {
              return Response.json({ ok: false, error: 'Wrong password. Try again.' }, { status: 401 })
            }
            let rows = await sql`select id, email, name, role from nspaces.users where email = ${OWNER_EMAIL} limit 1`
            if (!rows.length) {
              rows = await sql`insert into nspaces.users (email, password_hash, name, role)
                values (${OWNER_EMAIL}, ${await hash(password)}, ${OWNER_NAME}, 'super_admin')
                returning id, email, name, role`
            }
            const owner = rows[0] as any
            const token = randomBytes(32).toString('hex')
            await sql`insert into nspaces.sessions (token, user_id, expires_at) values (${token}, ${owner.id}, now() + interval '30 days')`
            return Response.json({ ok: true, user: publicUser(owner) }, {
              headers: { 'set-cookie': `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000; Secure` },
            })
          }

          if (action === 'signup') {
            return Response.json({ ok: false, error: 'Sign-up is closed. Use the access password.' }, { status: 403 })
          }

          if (action === 'signup_legacy') {
            const email = String(body['email'] || '').trim().toLowerCase()
            const password = String(body['password'] || '')
            const name = String(body['name'] || '').trim() || email.split('@')[0]
            const role = ['super_admin', 'agency_staff', 'client'].includes(String(body['role'])) ? String(body['role']) : 'client'
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return Response.json({ ok: false, error: 'Enter a valid email address.' }, { status: 400 })
            if (password.length < 8) return Response.json({ ok: false, error: 'Use at least 8 characters.' }, { status: 400 })
            const exists = await sql`select 1 from nspaces.users where email = ${email}`
            if (exists.length) return Response.json({ ok: false, error: 'That email already has an account.' }, { status: 409 })
            const rows = await sql`insert into nspaces.users (email, password_hash, name, role)
              values (${email}, ${await hash(password)}, ${name}, ${role})
              returning id, email, name, role`
            const user = rows[0] as any
            const token = randomBytes(32).toString('hex')
            await sql`insert into nspaces.sessions (token, user_id, expires_at) values (${token}, ${user.id}, now() + interval '30 days')`
            return Response.json({ ok: true, user: publicUser(user) }, {
              headers: { 'set-cookie': `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000; Secure` },
            })
          }

          if (action === 'signin') {
            const email = String(body['email'] || '').trim().toLowerCase()
            const password = String(body['password'] || '')
            const rows = await sql`select id, email, name, role, password_hash from nspaces.users where email = ${email} limit 1`
            const row = rows[0] as any
            if (!row || !(await verify(password, row.password_hash))) {
              return Response.json({ ok: false, error: 'Invalid login credentials' }, { status: 401 })
            }
            const token = randomBytes(32).toString('hex')
            await sql`insert into nspaces.sessions (token, user_id, expires_at) values (${token}, ${row.id}, now() + interval '30 days')`
            return Response.json({ ok: true, user: publicUser(row) }, {
              headers: { 'set-cookie': `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000; Secure` },
            })
          }

          if (action === 'signout') {
            const token = readCookie(request, COOKIE)
            if (token) await sql`delete from nspaces.sessions where token = ${token}`
            return Response.json({ ok: true }, { headers: { 'set-cookie': `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure` } })
          }

          return Response.json({ ok: false, error: `unknown action: ${action}` }, { status: 400 })
        } catch (e) {
          return Response.json({ ok: false, error: (e as Error).message }, { status: 500 })
        }
      },
    },
  },
})
