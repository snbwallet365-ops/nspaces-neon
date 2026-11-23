import { createFileRoute } from '@tanstack/react-router'

/**
 * Google / Firebase browser key status for automations.
 * The key stays on the server; the browser only learns whether it is present.
 */
export const Route = createFileRoute('/api/google/health')({
  server: {
    handlers: {
      GET: async () => {
        const browserKey = String(process.env['GOOGLE_API_KEY'] || process.env['FIREBASE_API_KEY'] || '').trim()
        const geminiKey = String(process.env['GEMINI_API_KEY'] || process.env['GEMINI_API_KEY_7'] || '').trim()
        const coarenaKey = String(process.env['COARENA_API_KEY'] || process.env['COARENA_API_KEY_2'] || '').trim()
        return Response.json(
          {
            ok: true,
            browserKey: { configured: browserKey.length > 0, prefix: browserKey ? `${browserKey.slice(0, 6)}…` : null },
            gemini: { configured: geminiKey.length > 0 },
            coarena: { configured: coarenaKey.length > 0 },
            note: 'Keys are read server-side only and are never included in the client bundle.',
          },
          { headers: { 'cache-control': 'no-store' } }
        )
      },
    },
  },
})
