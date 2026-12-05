import { createFileRoute } from '@tanstack/react-router'
import { Client } from '@run-cloud/sdk'

/**
 * Cloud browser bridge — a real desktop Chromium in a run.cloud sandbox.
 * The API key stays on the server; the panel only ever receives a short-lived
 * noVNC capability URL or a single base64 frame.
 *
 * Actions: start | shot | click | type | key | goto | recipe | stop
 */

const NAME = 'nspaces-browser'

/** Run a shell command inside the sandbox (browser control needs a real display). */
async function sh(c: Client, id: string, cmd: string) {
  const r: any = await (c.sandboxes as any).exec(id, cmd)
  return String(r?.stdout ?? r?.output ?? '')
}

const CHROME = 'google-chrome --no-sandbox --disable-dev-shm-usage --start-maximized --user-data-dir=/tmp/chrome-prof'

/** Make sure a real Chrome window is up on display :0. */
async function ensureChrome(c: Client, id: string, url?: string) {
  const running = await sh(c, id, 'pgrep -f chrome-prof | head -1')
  if (!running.trim()) {
    await sh(c, id, `export DISPLAY=:0; (${CHROME} ${url || 'about:blank'} >/tmp/chrome.log 2>&1 &); sleep 6`)
    return true
  }
  return false
}

/** Navigate the live browser by driving the address bar. */
async function goTo(c: Client, id: string, url: string) {
  await ensureChrome(c, id, url)
  await sh(c, id, `export DISPLAY=:0; xdotool search --onlyvisible --name "Google Chrome" windowactivate --sync key ctrl+l; sleep 0.4; xdotool type --delay 12 '${url.replace(/'/g, "")}'; sleep 0.3; xdotool key Return; sleep 4`)
}


function client() {
  const apiKey = process.env['RUN_CLOUD_API_KEY'] || process.env['RUN_CLOUD_API_TOKEN']
  if (!apiKey) throw new Error('RUN_CLOUD_API_KEY is not set')
  return new Client({ apiKey, apiUrl: process.env['RUN_CLOUD_API_URL'] || 'https://api.run.cloud' })
}

async function ensureSandbox(c: Client) {
  const list = await c.sandboxes.list({ name: NAME })
  const live = list.find((s) => s.state === 'running') ?? list[0]
  if (live) {
    if (live.state !== 'running') await c.sandboxes.resume(live.id)
    return live
  }
  return c.sandboxes.create({
    image: 'runcloud/desktop',
    name: NAME,
    cpu: 1,
    memory: 2048,
    timeoutSeconds: 3600,
    idlePauseSeconds: 900,
  })
}

export const Route = createFileRoute('/api/cloud-browser')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: Record<string, any> = {}
        try { body = await request.json() } catch { /* empty body */ }
        const action = String(body['action'] || '')
        try {
          const c = client()
          if (action === 'start') {
            const sbx = await ensureSandbox(c)
            const desk = await c.sandboxes.desktop(sbx.id, { viewOnly: false })
            return Response.json({ ok: true, id: sbx.id, url: desk.url, expiresAt: desk.expiresAt })
          }
          const id = String(body['id'] || '')
          if (!id) return Response.json({ ok: false, error: 'id is required' }, { status: 400 })
          if (action === 'shot') {
            const r = await c.sandboxes.computer(id, { action: 'screenshot' })
            return Response.json({ ok: true, image: r.image ?? null, error: r.error ?? null })
          }
          if (action === 'click') {
            const r = await c.sandboxes.computer(id, { action: 'click', x: Number(body['x']) || 0, y: Number(body['y']) || 0 })
            return Response.json({ ok: true, image: r.image ?? null, error: r.error ?? null })
          }
          if (action === 'type') {
            const r = await c.sandboxes.computer(id, { action: 'type', text: String(body['text'] || '') })
            return Response.json({ ok: true, image: r.image ?? null, error: r.error ?? null })
          }
          if (action === 'key') {
            const r = await c.sandboxes.computer(id, { action: 'key', keys: String(body['keys'] || 'Return') })
            return Response.json({ ok: true, image: r.image ?? null, error: r.error ?? null })
          }
          if (action === 'goto') {
            const url = String(body['url'] || '').trim()
            if (!url) return Response.json({ ok: false, error: 'url is required' }, { status: 400 })
            await goTo(c, id, url)
            const shot = await c.sandboxes.computer(id, { action: 'screenshot' })
            return Response.json({ ok: true, url, image: shot.image ?? null })
          }
          if (action === 'exec') {
            const out = await sh(c, id, String(body['cmd'] || 'true'))
            return Response.json({ ok: true, out })
          }
          if (action === 'recipe') {
            const steps = Array.isArray(body['steps']) ? body['steps'] : []
            const log: any[] = []
            for (const st of steps) {
              const kind = String(st?.do || '')
              try {
                if (kind === 'goto') {
                  await goTo(c, id, String(st.url || ''))
                } else if (kind === 'exec') {
                  await sh(c, id, String(st.cmd || 'true'))
                } else if (kind === 'click') {
                  await c.sandboxes.computer(id, { action: 'click', x: Number(st.x) || 0, y: Number(st.y) || 0 })
                } else if (kind === 'type') {
                  await c.sandboxes.computer(id, { action: 'type', text: String(st.text || '') })
                } else if (kind === 'key') {
                  await c.sandboxes.computer(id, { action: 'key', keys: String(st.keys || 'Return') })
                } else if (kind === 'wait') {
                  await new Promise((res) => setTimeout(res, Math.min(8000, Number(st.ms) || 1500)))
                }
                log.push({ step: kind, ok: true })
              } catch (e) {
                log.push({ step: kind, ok: false, error: (e as Error).message })
              }
            }
            const shot = await c.sandboxes.computer(id, { action: 'screenshot' })
            return Response.json({ ok: true, log, image: shot.image ?? null })
          }
          if (action === 'stop') {
            await c.sandboxes.pause(id)
            return Response.json({ ok: true })
          }
          return Response.json({ ok: false, error: `unknown action: ${action}` }, { status: 400 })
        } catch (e) {
          return Response.json({ ok: false, error: (e as Error).message }, { status: 500 })
        }
      },
    },
  },
})
