import { createFileRoute } from '@tanstack/react-router'

/**
 * Reports whether the server holds a Coarena key, without ever returning it.
 * The browser uses this to show "workspace key active" instead of asking for a key.
 */
export const Route = createFileRoute('/api/coarena/health')({
  server: {
    handlers: {
      GET: async () => {
        const key = String(process.env['COARENA_API_KEY'] || process.env['VITE_COARENA_API_KEY'] || '').trim()
        const model = String(process.env['COARENA_MODEL'] || process.env['VITE_COARENA_MODEL'] || '').trim()
        return Response.json(
          {
            ok: true,
            keyConfigured: key.length > 0,
            keyPrefix: key ? `${key.slice(0, 4)}…` : null,
            model: model || null,
            baseUrl: 'https://coarena.ai/api/v1',
          },
          { headers: { 'cache-control': 'no-store' } }
        )
      },
    },
  },
})
