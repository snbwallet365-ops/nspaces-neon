import { createFileRoute } from '@tanstack/react-router'

/**
 * GitHub from inside the app: list every repo the saved tokens can reach, read
 * files, and commit changes back. Tokens stay on the server; the UI only sends
 * an account label.
 */
const ACCOUNTS: Record<string, string | undefined> = {
  nasim: process.env['GITHUB_TOKEN'],
  ops: process.env['GITHUB_TOKEN_OPS'] || process.env['GITHUB_TOKEN_2'],
}

function tokenFor(account?: string) {
  const key = String(account || 'nasim').toLowerCase()
  const t = ACCOUNTS[key] || ACCOUNTS['nasim']
  if (!t) throw new Error('No GitHub token is configured on the server')
  return t
}

async function gh(path: string, token: string, init?: RequestInit) {
  const r = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'nspaces-agent',
      ...(init?.headers || {}),
    },
  })
  const text = await r.text()
  let data: any = null
  try { data = JSON.parse(text) } catch { data = { raw: text } }
  if (!r.ok) throw new Error(data?.message || `GitHub error ${r.status}`)
  return data
}

export const Route = createFileRoute('/api/github')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as Record<string, any>
          const action = String(body['action'] || 'repos')
          const token = tokenFor(body['account'])
          const owner = String(body['owner'] || '')
          const repo = String(body['repo'] || '')

          if (action === 'repos') {
            const list = await gh('/user/repos?per_page=100&sort=updated', token)
            const repos = (list as any[]).map((r) => ({
              full: r.full_name,
              name: r.name,
              owner: r.owner.login,
              private: r.private,
              branch: r.default_branch,
              updated: r.updated_at,
              url: r.html_url,
            }))
            return Response.json({ ok: true, repos })
          }

          if (!owner || !repo) return Response.json({ ok: false, error: 'owner and repo are required' }, { status: 400 })
          const base = `/repos/${owner}/${repo}`

          if (action === 'tree') {
            const branch = String(body['branch'] || '')
            const info = branch ? null : await gh(base, token)
            const ref = branch || info.default_branch
            const tree = await gh(`${base}/git/trees/${ref}?recursive=1`, token)
            const files = (tree.tree || [])
              .filter((n: any) => n.type === 'blob')
              .map((n: any) => ({ path: n.path, size: n.size }))
              .slice(0, 2000)
            return Response.json({ ok: true, branch: ref, files, truncated: !!tree.truncated })
          }

          if (action === 'file') {
            const path = String(body['path'] || '')
            const branch = String(body['branch'] || '')
            const f = await gh(`${base}/contents/${encodeURIComponent(path)}${branch ? `?ref=${branch}` : ''}`, token)
            const content = f.content ? Buffer.from(f.content, 'base64').toString('utf8') : ''
            return Response.json({ ok: true, path, sha: f.sha, content, size: f.size })
          }

          if (action === 'commit') {
            const path = String(body['path'] || '')
            const content = String(body['content'] ?? '')
            const message = String(body['message'] || `chore: update ${path}`)
            const branch = String(body['branch'] || '')
            const api = `${base}/contents/${encodeURIComponent(path)}`
            let sha: string | undefined
            try { const cur = await gh(`${api}${branch ? `?ref=${branch}` : ''}`, token); sha = cur.sha } catch { /* new file */ }
            const put = await gh(api, token, {
              method: 'PUT',
              body: JSON.stringify({ message, content: Buffer.from(content, 'utf8').toString('base64'), ...(branch ? { branch } : {}), ...(sha ? { sha } : {}) }),
            })
            return Response.json({ ok: true, path, commit: put.commit?.sha, url: put.commit?.html_url })
          }

          return Response.json({ ok: false, error: `unknown action: ${action}` }, { status: 400 })
        } catch (e) {
          return Response.json({ ok: false, error: (e as Error).message }, { status: 500 })
        }
      },
    },
  },
})
