import { createFileRoute } from '@tanstack/react-router'
import { poolStatus } from '@/grok/lib/keyPool'
import { neonPing, neonReady } from '@/grok/lib/neon'
import { baseReady } from '@/grok/lib/baseStore'
import { liveModules, MODULES } from '@/grok/lib/visa/knowledge'
import { isStale, SOURCES } from '@/grok/lib/visa/sources'

/**
 * One honest readiness report for the visa system.
 *
 * Says what is live, what is scaffold, what is research-only, and which official
 * sources have gone stale. Never reports a capability as ready when it is not.
 */
export const Route = createFileRoute('/api/visa/status')({
  server: {
    handlers: {
      GET: async () => {
        const pool = poolStatus()
        const env = process.env
        const checked = SOURCES.map((s) => ({ id: s.id, country: s.country, stale: isStale(s), checkedAt: s.checkedAt }))

        return Response.json(
          {
            ok: true,
            at: new Date().toISOString(),
            model: {
              provider: 'coarena',
              default: String(env['COARENA_MODEL'] || 'deepseek-v4-1-flash-1017'),
              keysConfigured: pool.length,
              keysAvailable: pool.filter((p) => p.available).length,
            },
            database: {
              primary: neonReady() ? 'neon' : baseReady() ? 'cloudflare-kv' : 'device',
              neonConfigured: neonReady(),
              kvFallback: baseReady(),
              neon: await neonPing(),
              supabaseConfigured: Boolean(env['SUPABASE_URL'] && env['SUPABASE_PUBLISHABLE_KEY']),
              serverPersistence: neonReady() || baseReady(),
              note: neonReady()
                ? 'Tickets and comments are stored in Neon Postgres. Cases still live on the device until the case tables are migrated.'
                : 'No permanent base configured on this deployment.',
            },
            countries: {
              live: liveModules().map((m) => m.country),
              scaffold: MODULES.filter((m) => m.status === 'scaffold').map((m) => m.country),
              research: MODULES.filter((m) => m.status === 'research').map((m) => m.country),
            },
            sources: { total: checked.length, stale: checked.filter((c) => c.stale).length, detail: checked },
            safety: {
              portalAutomation: 'disabled',
              immiAccountAutomation: 'disabled without written Department permission',
              payment: 'human controlled',
              finalSubmission: 'human controlled',
              documentFabrication: 'blocked',
            },
          },
          { headers: { 'cache-control': 'no-store' } }
        )
      },
    },
  },
})
