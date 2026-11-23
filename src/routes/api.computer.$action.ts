import { createFileRoute } from '@tanstack/react-router'

/**
 * Hosted browser bridge — the same shapes the local Playwright server returns,
 * implemented with a real server-side fetch so the browser tools work on any
 * device without `node server/index.mjs`.
 *
 * Honest limits: this reads HTML and text. It cannot click or type on a live
 * Chromium and it does not produce real screenshots; callers get `screenshot: null`
 * so the UI never shows a fake frame.
 */

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

function normalize(input: string): string {
  const raw = String(input || '').trim()
  if (!raw) throw new Error('url is required')
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
}

function toText(html: string): { title: string; text: string; links: { title: string; url: string }[] } {
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim())
  const links: { title: string; url: string }[] = []
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = m[1] ?? ''
    const label = decodeEntities((m[2] ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
    if (label && /^https?:/i.test(href) && links.length < 40) links.push({ title: label.slice(0, 120), url: href })
  }
  const text = decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return { title, text: text.slice(0, 24000), links }
}

async function readPage(url: string) {
  const target = normalize(url)
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 20000)
  try {
    const res = await fetch(target, {
      signal: ctl.signal,
      redirect: 'follow',
      headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' },
    })
    const html = await res.text()
    const parsed = toText(html)
    return {
      url: res.url || target,
      status: res.status,
      title: parsed.title,
      text: parsed.text,
      links: parsed.links,
      screenshot: null as string | null,
      mode: 'cloud-reader',
    }
  } finally {
    clearTimeout(timer)
  }
}

export const Route = createFileRoute('/api/computer/$action')({
  server: {
    handlers: {
      GET: async ({ params, request }: any) => {
        const action = String(params?.action ?? '')
        const q = new URL(request.url).searchParams
        if (action === 'health') {
          return Response.json(
            { ok: true, mode: 'cloud-reader', click: false, screenshot: false, note: 'Hosted fetch reader. Click/type needs the local Playwright server.' },
            { headers: { 'cache-control': 'no-store' } }
          )
        }
        if (action === 'goto' || action === 'read') {
          try {
            return Response.json(await readPage(q.get('url') || ''), { headers: { 'cache-control': 'no-store' } })
          } catch (e: any) {
            return Response.json({ error: e?.message ?? 'Could not read that page' }, { status: 400 })
          }
        }
        if (action === 'search') {
          const query = q.get('query') || ''
          try {
            const page = await readPage(`https://duckduckgo.com/html/?q=${encodeURIComponent(query)}`)
            return Response.json({ ...page, results: page.links.slice(0, 10) }, { headers: { 'cache-control': 'no-store' } })
          } catch (e: any) {
            return Response.json({ error: e?.message ?? 'Search failed' }, { status: 400 })
          }
        }
        if (action === 'screenshot') {
          return Response.json({ screenshot: null, note: 'No real screenshot in cloud-reader mode.' }, { headers: { 'cache-control': 'no-store' } })
        }
        return Response.json({ error: `Unknown action ${action}` }, { status: 404 })
      },
      POST: async ({ params, request }: any) => {
        const action = String(params?.action ?? '')
        let body: any = {}
        try {
          body = await request.json()
        } catch {
          body = {}
        }
        if (action === 'goto' || action === 'read') {
          try {
            return Response.json(await readPage(body?.url || ''), { headers: { 'cache-control': 'no-store' } })
          } catch (e: any) {
            return Response.json({ error: e?.message ?? 'Could not read that page' }, { status: 400 })
          }
        }
        if (action === 'search') {
          try {
            const page = await readPage(`https://duckduckgo.com/html/?q=${encodeURIComponent(body?.query || '')}`)
            return Response.json({ ...page, results: page.links.slice(0, 10) }, { headers: { 'cache-control': 'no-store' } })
          } catch (e: any) {
            return Response.json({ error: e?.message ?? 'Search failed' }, { status: 400 })
          }
        }
        if (action === 'screenshot') {
          return Response.json({ screenshot: null, note: 'No real screenshot in cloud-reader mode.' }, { headers: { 'cache-control': 'no-store' } })
        }
        return Response.json({ error: `Unknown action ${action}` }, { status: 404 })
      },
    },
  },
})
