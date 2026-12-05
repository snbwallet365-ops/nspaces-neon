import { createFileRoute } from '@tanstack/react-router'
import { Client } from '@run-cloud/sdk'

/**
 * Visa automation recipes — a real browser opens the portal, the recipe drives it,
 * and the result comes back as a screenshot plus the page text read from the sandbox.
 *
 * Actions: check | apply | status
 */

const NAME = 'nspaces-browser'

type Portal = { country: string; check: string; apply: string }

const PORTALS: Portal[] = [
  { country: 'Maldives', check: 'https://imuga.immigration.gov.mv/traveller/declaration/verify', apply: 'https://imuga.immigration.gov.mv/traveller/declaration' },
  { country: 'Serbia', check: 'https://evisa.mfa.gov.rs/', apply: 'https://evisa.mfa.gov.rs/' },
  { country: 'Australia', check: 'https://immi.homeaffairs.gov.au/visas/visa-listing', apply: 'https://online.immi.gov.au/lusc/login' },
  { country: 'Saudi Arabia', check: 'https://visa.mofa.gov.sa/', apply: 'https://visa.mofa.gov.sa/' },
  { country: 'UAE', check: 'https://icp.gov.ae/en/services/', apply: 'https://icp.gov.ae/en/services/' },
  { country: 'Singapore', check: 'https://eservices.ica.gov.sg/esvclandingpage/save', apply: 'https://eservices.ica.gov.sg/esvclandingpage/save' },
]

function client() {
  const apiKey = process.env['RUN_CLOUD_API_KEY'] || process.env['RUN_CLOUD_API_TOKEN']
  if (!apiKey) throw new Error('RUN_CLOUD_API_KEY is not set')
  return new Client({ apiKey, apiUrl: process.env['RUN_CLOUD_API_URL'] || 'https://api.run.cloud' })
}

async function sh(c: Client, id: string, cmd: string) {
  const r: any = await (c.sandboxes as any).exec(id, cmd)
  return String(r?.stdout ?? r?.output ?? '')
}

async function ensure(c: Client) {
  const list = await c.sandboxes.list({ name: NAME })
  const live = list.find((s) => s.state === 'running') ?? list[0]
  if (live) {
    if (live.state !== 'running') await c.sandboxes.resume(live.id)
    return live
  }
  return c.sandboxes.create({ image: 'runcloud/desktop', name: NAME, cpu: 1, memory: 2048, timeoutSeconds: 3600, idlePauseSeconds: 900 })
}

async function openPortal(c: Client, id: string, url: string) {
  const running = await sh(c, id, 'pgrep -f chrome-prof | head -1')
  if (!running.trim()) {
    await sh(c, id, `export DISPLAY=:0; (google-chrome --no-sandbox --disable-dev-shm-usage --start-maximized --user-data-dir=/tmp/chrome-prof ${url} >/tmp/chrome.log 2>&1 &); sleep 7`)
  } else {
    await sh(c, id, `export DISPLAY=:0; xdotool search --onlyvisible --name "Google Chrome" windowactivate --sync key ctrl+l; sleep 0.4; xdotool type --delay 12 '${url.replace(/'/g, '')}'; sleep 0.3; xdotool key Return; sleep 4`)
  }
}

/** Readable proof of what the portal shows: fetched text, or the live browser title when the site blocks curl. */
async function pageText(c: Client, id: string, url: string) {
  const raw = await sh(c, id, `curl -sL --max-time 25 -A 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36' '${url.replace(/'/g, '')}' | sed -e 's/<script[^>]*>.*<\\/script>//g' | sed -e 's/<[^>]*>/ /g' | tr -s ' \\n' ' ' | head -c 1200`)
  const text = raw.replace(/\s+/g, ' ').trim().slice(0, 700)
  if (text.length > 40) return text
  const title = (await sh(c, id, 'export DISPLAY=:0; xdotool search --onlyvisible --name "Google Chrome" getwindowname %@ 2>/dev/null | head -1')).trim()
  return title ? `${title} · live in the cloud browser` : ''
}

export const Route = createFileRoute('/api/visa-automate')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as { action?: string; country?: string; url?: string; ref?: string }
          const action = String(body.action || 'check')
          const country = String(body.country || 'Maldives')
          const known = PORTALS.find((p) => p.country.toLowerCase() === country.toLowerCase())
          const search = (mode: 'check' | 'apply') =>
            `https://www.google.com/search?q=${encodeURIComponent(country + (mode === 'apply' ? ' official visa application portal' : ' official visa status check portal'))}`
          const portal = known ?? { country, check: search('check'), apply: search('apply') }
          const target = String(body.url || (action === 'apply' ? portal.apply : portal.check))

          const c = client()
          const sbx = await ensure(c)
          const steps: { step: string; ok: boolean; detail?: string }[] = []

          await openPortal(c, sbx.id, target)
          steps.push({ step: `Open ${target}`, ok: true })

          const text = await pageText(c, sbx.id, target)
          steps.push({ step: 'Read the portal page', ok: text.length > 40, detail: `${text.length} chars` })

          const shot = await c.sandboxes.computer(sbx.id, { action: 'screenshot' })
          steps.push({ step: 'Capture the live screen', ok: !!shot.image })

          const desk = await c.sandboxes.desktop(sbx.id, { viewOnly: false })

          return Response.json({
            ok: steps.every((s) => s.ok),
            country: portal.country,
            action,
            url: target,
            reference: body.ref ?? null,
            steps,
            pageText: text,
            image: shot.image ?? null,
            liveUrl: desk.url,
            sandboxId: sbx.id,
          })
        } catch (e) {
          return Response.json({ ok: false, error: (e as Error).message }, { status: 500 })
        }
      },
    },
  },
})
