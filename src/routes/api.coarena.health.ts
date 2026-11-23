import { createFileRoute } from '@tanstack/react-router'
import { poolStatus } from '@/grok/lib/keyPool'

/**
 * Reports whether the server holds a Coarena key, without ever returning it.
 * The browser uses this to show "workspace key active" instead of asking for a key.
 */
export const Route = createFileRoute('/api/coarena/health')({
  server: {
    handlers: {
      GET: async () => {
        const pool = poolStatus()
        const model = String(process.env['COARENA_MODEL'] || process.env['VITE_COARENA_MODEL'] || '').trim()
        return Response.json(
          {
            ok: true,
            keyConfigured: pool.length > 0,
            poolSize: pool.length,
            available: pool.filter((p) => p.available).length,
            pool,
            model: model || null,
            baseUrl: 'https://coarena.ai/api/v1',
          },
          { headers: { 'cache-control': 'no-store' } }
        )
      },
    },
  },
})
