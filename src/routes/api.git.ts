import { createFileRoute } from '@tanstack/react-router'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

/**
 * Git automation: pull the latest, stage everything, commit and push in one call.
 * Runs on the server with the repo token kept in the environment.
 */
const run = promisify(execFile)

async function git(cwd: string, args: string[]) {
  const { stdout, stderr } = await run('git', args, { cwd, timeout: 120000, maxBuffer: 4 * 1024 * 1024 })
  return (stdout || stderr || '').trim()
}

export const Route = createFileRoute('/api/git')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as { action?: string; message?: string; repoPath?: string }
          const action = String(body.action || 'status')
          const cwd = String(body.repoPath || process.env['GIT_REPO_PATH'] || process.cwd())
          const token = process.env['GITHUB_TOKEN']

          if (action === 'status') {
            const branch = await git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD'])
            const head = await git(cwd, ['log', '-1', '--pretty=%h %s'])
            const dirty = await git(cwd, ['status', '--porcelain'])
            return Response.json({ ok: true, branch, head, changes: dirty ? dirty.split('\n').length : 0 })
          }

          if (!token) throw new Error('GITHUB_TOKEN is not set on the server')

          if (action === 'pull') {
            await git(cwd, ['fetch', 'origin'])
            const out = await git(cwd, ['pull', '--rebase', '--autostash', 'origin', 'HEAD'])
            return Response.json({ ok: true, out })
          }

          if (action === 'push') {
            const message = String(body.message || `chore: automated update ${new Date().toISOString().slice(0, 16)}`)
            await git(cwd, ['add', '-A'])
            const status = await git(cwd, ['status', '--porcelain'])
            let committed = false
            if (status) {
              await git(cwd, ['-c', 'user.name=Nspaces Agent', '-c', 'user.email=agent@nspaces.app', 'commit', '-m', message])
              committed = true
            }
            const branch = await git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD'])
            const out = await git(cwd, ['push', 'origin', branch])
            const head = await git(cwd, ['log', '-1', '--pretty=%h %s'])
            return Response.json({ ok: true, committed, branch, head, out })
          }

          if (action === 'push-file' || action === 'commit') {
            // Serverless-safe path: commit through the GitHub contents API, so it
            // works anywhere without a checkout on disk.
            const owner = process.env['GITHUB_OWNER'] || 'Nasim8499'
            const repo = process.env['GITHUB_REPO'] || 'coarena365'
            const path = String((body as any).path || '')
            const content = String((body as any).content || '')
            if (!path) return Response.json({ ok: false, error: 'path is required' }, { status: 400 })
            const api = `https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}`
            const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'nspaces-agent' }
            let sha: string | undefined
            const cur = await fetch(api, { headers })
            if (cur.ok) { const j: any = await cur.json(); sha = j.sha }
            const put = await fetch(api, {
              method: 'PUT',
              headers,
              body: JSON.stringify({
                message: String(body.message || `chore: automated update ${new Date().toISOString().slice(0, 16)}`),
                content: Buffer.from(content, 'utf8').toString('base64'),
                ...(sha ? { sha } : {}),
              }),
            })
            const out: any = await put.json()
            if (!put.ok) throw new Error(out?.message || `GitHub push failed (${put.status})`)
            return Response.json({ ok: true, path, commit: out?.commit?.sha, url: out?.commit?.html_url })
          }

          return Response.json({ ok: false, error: `unknown action: ${action}` }, { status: 400 })
        } catch (e) {
          return Response.json({ ok: false, error: (e as Error).message }, { status: 500 })
        }
      },
    },
  },
})
