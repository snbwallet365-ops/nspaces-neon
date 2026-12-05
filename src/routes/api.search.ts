import { createFileRoute } from '@tanstack/react-router'

/**
 * Web search for the agents. The provider stays an implementation detail: the UI
 * only ever says "web search", never the vendor name.
 */
export const Route = createFileRoute('/api/search')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as { query?: string; numResults?: number }
          const query = String(body.query || '').trim()
          if (!query) return Response.json({ ok: false, error: 'query is required' }, { status: 400 })

          const key = process.env['EXA_API_KEY'] || process.env['SEARCH_API_KEY']
          if (!key) return Response.json({ ok: false, error: 'search is not configured yet', results: [] }, { status: 200 })

          const r = await fetch('https://api.exa.ai/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-api-key': key },
            body: JSON.stringify({
              query,
              numResults: Math.min(10, Number(body.numResults) || 5),
              contents: { text: { maxCharacters: 900 } },
            }),
          })
          const data: any = await r.json()
          if (!r.ok) throw new Error(data?.error || `search failed (${r.status})`)
          const results = (data.results || []).map((x: any) => ({
            title: x.title || x.url,
            url: x.url,
            snippet: String(x.text || x.summary || '').replace(/\s+/g, ' ').slice(0, 500),
          }))
          return Response.json({ ok: true, query, results })
        } catch (e) {
          return Response.json({ ok: false, error: (e as Error).message, results: [] }, { status: 500 })
        }
      },
    },
  },
})
