import { createFileRoute } from '@tanstack/react-router'
import { SOURCES } from '@/grok/lib/visa/sources'

/**
 * Runtime re-check of the official pages.
 *
 * Fetches each government page, records the live HTTP status, the page title and
 * the moment it was checked. It stores no copy of the page content, so advice
 * always comes from the authority itself.
 */
export const Route = createFileRoute('/api/visa/sources')({
  server: {
    handlers: {
      GET: async ({ request }: any) => {
        const only = new URL(request.url).searchParams.get('country')
        const list = only ? SOURCES.filter((s) => s.country.toLowerCase() === only.toLowerCase()) : SOURCES

        const checked = await Promise.all(
          list.map(async (source) => {
            const started = Date.now()
            try {
              const ctl = new AbortController()
              const timer = setTimeout(() => ctl.abort(), 12000)
              const r = await fetch(source.url, {
                signal: ctl.signal,
                redirect: 'follow',
                headers: { 'user-agent': 'VisaHOBe-source-check/1.0 (+agency compliance check)' },
              })
              clearTimeout(timer)
              const html = r.ok ? await r.text() : ''
              const title = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() ?? ''
              // Some Home Affairs pages render the heading client-side and ship no
              // <title>, so a content marker is the honest signal for those.
              const markerHit = source.marker ? html.toLowerCase().includes(source.marker.toLowerCase()) : false
              const titleHit = title ? title.toLowerCase().includes(source.title.toLowerCase().slice(0, 12)) : false
              return {
                id: source.id,
                country: source.country,
                url: source.url,
                expectedTitle: source.title,
                liveTitle: title.slice(0, 160),
                status: r.status,
                ok: r.ok,
                ms: Date.now() - started,
                checkedAt: new Date().toISOString(),
                markerHit,
                titleMatches: titleHit || markerHit,
              }
            } catch (e) {
              return {
                id: source.id,
                country: source.country,
                url: source.url,
                expectedTitle: source.title,
                liveTitle: '',
                status: 0,
                ok: false,
                ms: Date.now() - started,
                checkedAt: new Date().toISOString(),
                titleMatches: false,
                error: e instanceof Error ? e.message : 'fetch failed',
              }
            }
          })
        )

        return Response.json(
          { checkedAt: new Date().toISOString(), count: checked.length, sources: checked },
          { headers: { 'cache-control': 'no-store' } }
        )
      },
    },
  },
})
