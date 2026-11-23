import { createFileRoute } from '@tanstack/react-router'
import { candidates, poolSize, withKey } from '@/grok/lib/keyPool'

/**
 * Streaming proxy for chat completions.
 * Keeps COARENA_API_KEY on the server and streams tokens straight to the client,
 * so replies appear token by token instead of after a long pause.
 */
export const Route = createFileRoute('/api/coarena/chat')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!poolSize()) {
          return Response.json(
            { error: 'No Coarena key is configured on the server. Add COARENA_API_KEY in Lovable secrets or the Vercel dashboard.' },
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

        const attempt = await withKey(
          (key) =>
            fetch('https://coarena.ai/api/v1/chat/completions', {
              method: 'POST',
              headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
              body: JSON.stringify({
                model: body.model || process.env['COARENA_MODEL'] || 'deepseek-v4-1-flash-1017',
                messages,
                stream: body.stream !== false,
                temperature: typeof body.temperature === 'number' ? body.temperature : 0.6,
              }),
            }),
          async (res) => res
        )

        if (!attempt.ok || !attempt.value) {
          return Response.json(
            { error: attempt.error || `Upstream error ${attempt.status}`, keysTried: attempt.tried },
            { status: attempt.status === 401 ? 401 : 502 }
          )
        }
        const upstream = attempt.value

        return new Response(upstream.body, {
          status: 200,
          headers: {
            'content-type': upstream.headers.get('content-type') || 'text/event-stream; charset=utf-8',
            'cache-control': 'no-store, no-transform',
            'x-accel-buffering': 'no',
            'x-key-slot': String(attempt.slot ?? 1),
          },
        })
      },
    },
  },
})
