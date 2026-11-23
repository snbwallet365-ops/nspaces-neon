import { createFileRoute } from '@tanstack/react-router'

/**
 * Google Drive proxy.
 *
 * - With a user OAuth token (Authorization: Bearer …) the caller's own Drive is used.
 * - With no token, GOOGLE_API_KEY_3 is used, which only reaches files that are
 *   already public or shared with "anyone with the link". The response says which
 *   mode served the request so the UI never overstates what it can see.
 */

const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
const FIELDS = 'files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink)'

function withKey(url: string, key: string): string {
  if (!key) return url
  return `${url}${url.includes('?') ? '&' : '?'}key=${encodeURIComponent(key)}`
}

function keyFromEnv(): string {
  return String(
    process.env['GOOGLE_API_KEY_3'] || process.env['GOOGLE_API_KEY'] || process.env['FIREBASE_API_KEY'] || ''
  ).trim()
}

function tokenFrom(request: Request): string {
  const raw = request.headers.get('authorization') || ''
  return raw.replace(/^Bearer\s+/i, '').trim()
}

function modeOf(token: string, key: string): 'oauth' | 'api-key' | 'none' {
  if (token) return 'oauth'
  if (key) return 'api-key'
  return 'none'
}

export const Route = createFileRoute('/api/drive/$action')({
  server: {
    handlers: {
      GET: async ({ params, request }: any) => {
        const action = String(params?.action ?? '')
        const url = new URL(request.url)
        const token = tokenFrom(request)
        const key = keyFromEnv()
        const mode = modeOf(token, key)

        if (action === 'health') {
          return Response.json(
            {
              ok: true,
              mode,
              oauthConnected: !!token,
              apiKeyConfigured: !!key,
              note: 'Private Drive files need OAuth consent; an API key only reaches public or link-shared files.',
            },
            { headers: { 'cache-control': 'no-store' } }
          )
        }

        if (action === 'list') {
          if (mode === 'none') return Response.json({ error: 'No Drive credentials available' }, { status: 400 })
          const limit = Math.min(Number(url.searchParams.get('limit') || 30), 100)
          const extra = url.searchParams.get('q') || ''
          const q = extra ? `(${extra})` : `trashed=false`
          const target = `${API}/files?pageSize=${limit}&fields=${encodeURIComponent(FIELDS)}&orderBy=modifiedTime desc&q=${encodeURIComponent(q)}`
          const res = await fetch(withKey(target, key), { headers: token ? { authorization: `Bearer ${token}` } : {} })
          const json = await res.json().catch(() => ({}))
          if (!res.ok) {
            return Response.json({ error: json?.error?.message || `Drive list failed (${res.status})`, mode }, { status: res.status })
          }
          return Response.json({ files: json.files ?? [], mode }, { headers: { 'cache-control': 'no-store' } })
        }

        if (action === 'download') {
          if (mode === 'none') return Response.json({ error: 'No Drive credentials available' }, { status: 400 })
          const fileId = url.searchParams.get('fileId') || ''
          if (!fileId) return Response.json({ error: 'fileId is required' }, { status: 400 })
          const target = withKey(`${API}/files/${encodeURIComponent(fileId)}?alt=media`, key)
          const res = await fetch(target, { headers: token ? { authorization: `Bearer ${token}` } : {} })
          if (!res.ok) {
            const j = await res.json().catch(() => ({}))
            return Response.json({ error: j?.error?.message || `Download failed (${res.status})`, mode }, { status: res.status })
          }
          return new Response(res.body, {
            status: 200,
            headers: {
              'content-type': res.headers.get('content-type') || 'application/octet-stream',
              'cache-control': 'no-store',
            },
          })
        }

        return Response.json({ error: `Unknown action ${action}` }, { status: 404 })
      },

      POST: async ({ params, request }: any) => {
        const action = String(params?.action ?? '')
        const token = tokenFrom(request)
        const key = keyFromEnv()

        if (action === 'upload') {
          if (!token) {
            return Response.json(
              { error: 'Uploading needs Google Drive sign-in. Connect Drive first (OAuth), an API key cannot write to a Drive.' },
              { status: 401 }
            )
          }
          const form = await request.formData()
          const file = form.get('file')
          const folderId = String(form.get('folderId') || '')
          if (!(file instanceof File)) return Response.json({ error: 'file is required' }, { status: 400 })
          if (file.size > 25 * 1024 * 1024) return Response.json({ error: 'File is larger than 25MB' }, { status: 400 })

          const metadata: Record<string, any> = { name: file.name }
          if (folderId) metadata['parents'] = [folderId]

          const boundary = '----nspaces' + Math.random().toString(36).slice(2)
          const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${file.type || 'application/octet-stream'}\r\n\r\n`
          const tail = `\r\n--${boundary}--`
          const bytes = new Uint8Array(await file.arrayBuffer())
          const body = new Uint8Array(head.length + bytes.length + tail.length)
          body.set(new TextEncoder().encode(head), 0)
          body.set(bytes, head.length)
          body.set(new TextEncoder().encode(tail), head.length + bytes.length)

          const res = await fetch(`${UPLOAD}?uploadType=multipart&fields=${encodeURIComponent(FIELDS.replace('files(', '').replace(')', ''))}`, {
            method: 'POST',
            headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/related; boundary=${boundary}` },
            body,
          })
          const json = await res.json().catch(() => ({}))
          if (!res.ok) {
            return Response.json({ error: json?.error?.message || `Upload failed (${res.status})` }, { status: res.status })
          }
          return Response.json({ file: json, mode: 'oauth' })
        }

        return Response.json({ error: `Unknown action ${action}` }, { status: 404 })
      },
    },
  },
})
