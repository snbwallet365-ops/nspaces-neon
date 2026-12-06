import { createFileRoute } from '@tanstack/react-router'
import { Client } from '@run-cloud/sdk'
import { requireApproval } from '@/lib/hitlServer'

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
          // HITL: any step that submits, pays, answers an OTP/CAPTCHA or messages a
          // client must carry an approval id. The guard is disarmed-safe.
          const hitlKind = String(body['hitlKind'] || '')
          if (hitlKind) requireApproval(hitlKind, body['hitlId'] ? String(body['hitlId']) : null)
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
          if (action === 'profile') {
            const out = await sh(c, id, 'mkdir -p /home/user/pwprofile && du -sh /home/user/pwprofile 2>/dev/null | cut -f1')
            return Response.json({ ok: true, profile: '/home/user/pwprofile', size: String(out || '').trim() || '0' })
          }
          if (action === 'playwright') {
            const url = String(body['url'] || '').trim()
            if (!url) return Response.json({ ok: false, error: 'url is required' }, { status: 400 })
            const target = url.startsWith('http') ? url : `https://${url}`
            const py = `import json, sys
try:
    from playwright.sync_api import sync_playwright
except Exception:
    print(json.dumps({"ok": False, "error": "playwright module missing"})); sys.exit(0)
url = sys.argv[1]
out = {"ok": False, "error": "no browser launched"}
try:
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(
            "/home/user/pwprofile", headless=False, viewport=None,
            executable_path="/usr/local/bin/google-chrome",
            args=["--no-sandbox", "--disable-dev-shm-usage", "--start-maximized"],
        )
        pg = ctx.pages[0] if ctx.pages else ctx.new_page()
        pg.goto(url, wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(1800)
        try:
            text = pg.evaluate("document.body ? document.body.innerText : ''") or ""
        except Exception:
            text = ""
        pg.screenshot(path="/tmp/pw.jpg", type="jpeg", quality=62, scale="css")
        out = {"ok": True, "title": pg.title(), "text": " ".join(text.split())[:500], "shot": "/tmp/pw.jpg"}
        ctx.close()
except Exception as e:
    out = {"ok": False, "error": str(e)[:240]}
print(json.dumps(out))
`
            const b64 = Buffer.from(py).toString('base64')
            const install = 'python3 -c "import playwright" 2>/dev/null || (python3 -m pip --version >/dev/null 2>&1 || (apt-get update -qq >/dev/null 2>&1; apt-get install -y -qq python3-pip >/dev/null 2>&1); python3 -m pip install --quiet --break-system-packages playwright >/dev/null 2>&1)'
            const cmd = [
              'mkdir -p /home/user/pwprofile',
              install,
              `echo '${b64}' | base64 -d > /tmp/pw.py`,
              `DISPLAY=:0 python3 /tmp/pw.py '${target.replace(/'/g, '')}' 2>&1 | tail -c 4000`,
            ].join('; ')
            const out = String(await sh(c, id, cmd) || '')
            const line = out.trim().split('\n').filter((l) => l.startsWith('{')).pop() || ''
            if (!line) return Response.json({ ok: false, error: out.slice(-300) || 'Playwright produced no output' })
            let parsed: any = {}
            try { parsed = JSON.parse(line) } catch { return Response.json({ ok: false, error: line.slice(0, 300) }) }
            if (parsed.ok) {
              try {
                const img = String(await sh(c, id, 'base64 -w0 /tmp/pw.jpg 2>/dev/null | head -c 2000000') || '').trim()
                if (img) parsed.image = `data:image/jpeg;base64,${img}`
              } catch { /* image is optional */ }
            }
            return Response.json(parsed)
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
          const msg = (e as Error).message || 'browser action failed'
          const status = msg.startsWith('HITL') ? 428 : 500
          return Response.json({ ok: false, error: msg }, { status })
        }
      },
    },
  },
})
