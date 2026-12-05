import { createFileRoute } from '@tanstack/react-router'

/**
 * Vibe coding: one prompt in, a complete single-file app out — then the result is
 * committed to a GitHub repo so it is live and synced in real time.
 * The AI key and the GitHub token both stay on the server.
 */

const BASE = (process.env['BASE44_API_BASE'] || 'https://base44.app').replace(/\/$/, '')
const AGENT = process.env['BASE44_AGENT_ID'] || ''
const KEY = process.env['BASE44_API_KEY'] || process.env['AGENT_API_KEY'] || process.env['AI_AGENT_API_KEY'] || ''
const GH = process.env['GITHUB_TOKEN'] || process.env['GITHUB_TOKEN_4'] || ''

async function b44(path: string, init?: RequestInit) {
  const r = await fetch(`${BASE}/api/agents/${AGENT}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...(init?.headers || {}) },
  })
  const text = await r.text()
  let data: any = null
  try { data = JSON.parse(text) } catch { data = { raw: text } }
  if (!r.ok) throw new Error(data?.message || data?.error_type || `agent error ${r.status}`)
  return data
}

const SYS = `You are a senior product engineer. Reply with ONE complete, self-contained HTML file and nothing else.
Rules: no markdown fences, no explanation. Use inline <style> and <script>. Modern, polished, iOS-like design.
Responsive, mobile first, no external assets except system fonts and inline SVG. No placeholder comments.
Every button and form must actually work in the browser.`

async function generate(prompt: string): Promise<string> {
  const list = await b44('/conversations')
  let id = Array.isArray(list) && list[0]?.id ? list[0].id : ''
  if (!id) {
    const created = await b44('/conversations', { method: 'POST', body: JSON.stringify({}) })
    id = created?.id
  }
  if (!id) throw new Error('Could not open an agent conversation')
  const reply = await b44(`/conversations/${id}/messages`, {
    method: 'POST',
    body: JSON.stringify({ content: `${SYS}\n\nBuild this app: ${prompt}` }),
  })
  let out = String(reply?.content ?? '')
  const fence = out.match(/```(?:html)?\s*([\s\S]*?)```/i)
  if (fence) out = fence[1]
  const start = out.search(/<!doctype html|<html/i)
  if (start > 0) out = out.slice(start)
  if (!/<html[\s>]/i.test(out)) throw new Error('The model did not return a complete HTML app. Try a more specific prompt.')
  return out.trim()
}

async function gh(path: string, init?: RequestInit) {
  const r = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${GH}`,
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

async function push(owner: string, repo: string, branch: string, html: string, name: string) {
  if (!GH) throw new Error('No GitHub token is configured on the server')
  const path = `/repos/${owner}/${repo}/contents/${encodeURIComponent(name)}`
  let sha: string | undefined
  try { const cur = await gh(`${path}?ref=${branch}`); sha = cur.sha } catch { /* new file */ }
  const put = await gh(path, {
    method: 'PUT',
    body: JSON.stringify({
      message: `feat: ${name} built by Nspaces`,
      content: Buffer.from(html, 'utf8').toString('base64'),
      branch,
      ...(sha ? { sha } : {}),
    }),
  })
  return { commit: put.commit?.sha, url: put.commit?.html_url }
}

export const Route = createFileRoute('/api/build')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as { prompt?: string; owner?: string; repo?: string; branch?: string; file?: string; previewOnly?: boolean }
          const prompt = String(body.prompt || '').trim()
          if (prompt.length < 8) return Response.json({ ok: false, error: 'Describe the app in a few more words' }, { status: 400 })
          if (!KEY) return Response.json({ ok: false, error: 'No AI key is configured on the server' }, { status: 200 })

          const html = await generate(prompt)
          const file = String(body.file || 'index.html').replace(/^\/+/, '')
          if (body.previewOnly) return Response.json({ ok: true, html, file })

          const owner = String(body.owner || '')
          const repo = String(body.repo || '')
          if (!owner || !repo) return Response.json({ ok: true, html, file, pushed: false })
          const branch = String(body.branch || 'main')
          const res = await push(owner, repo, branch, html, file)
          return Response.json({ ok: true, html, file, pushed: true, owner, repo, branch, commit: res.commit, url: res.url })
        } catch (e) {
          return Response.json({ ok: false, error: (e as Error).message }, { status: 500 })
        }
      },
    },
  },
})
