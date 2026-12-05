import { createFileRoute } from '@tanstack/react-router'

/**
 * Full-app preview proxy.
 * Some sites refuse to be embedded (X-Frame-Options / CSP frame-ancestors), which
 * made a repo look like it "does not open". This streams the page from our own
 * origin and rewrites asset/link targets so any deployed app or website renders
 * full size inside the app.
 */
const MAX_BYTES = 4 * 1024 * 1024
const TIMEOUT_MS = 20000

function absolutise(html: string, base: string): string {
  const b = new URL(base)
  const origin = b.origin
  const fix = (u: string) => {
    if (!u || /^(data:|blob:|javascript:|mailto:|tel:|#|about:)/i.test(u)) return u
    if (u.startsWith('//')) return b.protocol + u
    if (u.startsWith('/')) return origin + u
    return u
  }
  return html
    .replace(/<head([^>]*)>/i, `<head$1><base href="${origin}${b.pathname.replace(/[^/]*$/, '')}">`)
    .replace(/\s(src|href|action|poster)=["'](\/[^"']*)["']/gi, (_m, a, u) => ` ${a}="${fix(u)}"`)
    .replace(/<meta[^>]+http-equiv=["']?content-security-policy["']?[^>]*>/gi, '')
}

export const Route = createFileRoute('/api/preview')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const target = new URL(request.url).searchParams.get('url') || ''
        if (!/^https?:\/\//i.test(target)) return new Response('url required', { status: 400 })
        let url: URL
        try { url = new URL(target) } catch { return new Response('bad url', { status: 400 }) }
        if (!/^https?:$/.test(url.protocol)) return new Response('bad protocol', { status: 400 })
        if (/(^|\.)(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/i.test(url.hostname)) return new Response('blocked host', { status: 403 })
        const ctl = new AbortController()
        const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
        try {
          const res = await fetch(url.toString(), {
            signal: ctl.signal,
            redirect: 'follow',
            headers: { 'user-agent': 'Mozilla/5.0 (compatible; NspacesPreview/1.0)', accept: 'text/html,application/xhtml+xml,*/*' },
          })
          const type = res.headers.get('content-type') || 'text/html'
          if (!/text\/html|application\/xhtml/i.test(type)) {
            // images, css, js: pass straight through so the proxied page keeps working
            const buf = await res.arrayBuffer()
            return new Response(buf, { headers: { 'content-type': type, 'cache-control': 'public, max-age=60' } })
          }
          const buf = await res.arrayBuffer()
          if (buf.byteLength > MAX_BYTES) return new Response('page too large to preview', { status: 413 })
          const html = absolutise(new TextDecoder().decode(buf), res.url || url.toString())
          return new Response(html, {
            status: res.status,
            headers: {
              'content-type': 'text/html; charset=utf-8',
              'cache-control': 'no-store',
              'x-frame-options': 'SAMEORIGIN',
            },
          })
        } catch (e) {
          const msg = e instanceof Error && e.name === 'AbortError' ? 'preview timed out' : 'preview failed'
          return new Response(`<!doctype html><meta charset="utf-8"><body style="font:15px -apple-system,system-ui;padding:28px;color:#8e8e93">${msg}. Open the site in a new tab.</body>`, { status: 504, headers: { 'content-type': 'text/html; charset=utf-8' } })
        } finally {
          clearTimeout(timer)
        }
      },
    },
  },
})
