import { createFileRoute } from '@tanstack/react-router'
import { assessAustralia } from '@/grok/lib/visa/eligibility'
import { evidencePlan, moduleFor } from '@/grok/lib/visa/knowledge'
import { isStale, sourcesFor } from '@/grok/lib/visa/sources'

/**
 * Public eligibility assessment.
 *
 * Answers what a visa agent asks first: given this passport and this
 * destination, which route applies, what evidence is needed, and which official
 * pages back the answer. It never claims approval.
 */
export const Route = createFileRoute('/api/visa/assess')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const passport = (url.searchParams.get('passport') || '').trim()
        const country = (url.searchParams.get('country') || 'Australia').trim()
        if (!passport) {
          return Response.json(
            { ok: false, error: 'passport is required, e.g. ?passport=Netherlands&country=Australia' },
            { status: 400 }
          )
        }

        const mod = moduleFor(country)
        const sources = sourcesFor(country).map((s) => ({
          id: s.id, url: s.url, title: s.title, checkedAt: s.checkedAt, stale: isStale(s),
        }))

        if (!mod || mod.status === 'research') {
          return Response.json({
            ok: true, passport, country, status: 'not_verified',
            message: `${country} is a research candidate only. No eligibility is claimed until the official requirements for a ${passport} passport are verified.`,
            sources,
          }, { headers: { 'cache-control': 'no-store' } })
        }

        if (country.toLowerCase() !== 'australia') {
          return Response.json({
            ok: true, passport, country, status: 'scaffold',
            message: `${country} is being prepared. Routing is not enabled yet, so no route is claimed.`,
            evidence: evidencePlan(mod), sources,
          }, { headers: { 'cache-control': 'no-store' } })
        }

        const result = assessAustralia(passport)
        return Response.json({
          ok: true, passport, country: 'Australia', status: mod.status,
          subclass: result.subclass, visaName: result.visaName, channel: result.channel,
          howToApply: result.howToApply, stay: result.stay,
          mustBeOutsideAustralia: result.mustBeOutsideAustralia,
          verify: result.verify, sourceIds: result.sourceIds,
          approvalGuaranteed: false, sources,
        }, { headers: { 'cache-control': 'no-store' } })
      },
    },
  },
})
