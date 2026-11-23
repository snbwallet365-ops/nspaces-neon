import { createFileRoute } from '@tanstack/react-router'

/**
 * Streaming proxy for chat completions.
 * Keeps COARENA_API_KEY on the server and streams tokens straight to the client,
 * so replies appear token by token instead of after a long pause.
 */
export const Route = createFileRoute('/api/coarena/chat')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = String(process.env['COARENA_API_KEY'] || process.env['VITE_COARENA_API_KEY'] || '').trim()
        if (!key) {
          return Response.json(
            { error: 'COARENA_API_KEY is not configured on the server. Add it in Lovable secrets or the Vercel dashboard.' },
            { status: 503 }
          )
        }
        let body: any = {}
        try {
          body = await request.json()
        } catch {
          return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
        }
        const messages = Array.isArray(body?.messages) ? body.messages : []
        if (!messages.length) return Response.json({ error: 'messages is required' }, { status: 400 })

        const upstream = await fetch('https://coarena.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: body.model || process.env['COARENA_MODEL'] || 'coarena-1',
            messages,
            stream: body.stream !== false,
            temperature: typeof body.temperature === 'number' ? body.temperature : 0.6,
          }),
        })

        if (!upstream.ok || !upstream.body) {
          const text = await upstream.text().catch(() => '')
          return Response.json(
            { error: text.slice(0, 300) || `Upstream error ${upstream.status}` },
            { status: upstream.status === 401 ? 401 : 502 }
          )
        }

        return new Response(upstream.body, {
          status: 200,
          headers: {
            'content-type': upstream.headers.get('content-type') || 'text/event-stream; charset=utf-8',
            'cache-control': 'no-store, no-transform',
            'x-accel-buffering': 'no',
          },
        })
      },
    },
  },
})
