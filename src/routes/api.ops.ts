import { createFileRoute } from '@tanstack/react-router'
import { neonReady, sql } from '@/grok/lib/neon'
import { COUNTRY_WORKFLOWS, checklistText, findWorkflow, readiness } from '@/grok/lib/workflows'
import { DEFAULT_ROUTINES, isDue, nextRun, resultText, runRoutine } from '@/grok/lib/routines'

/**
 * Operations API.
 *
 * GET  /api/ops?kind=workflows                 -> the country registry
 * GET  /api/ops?kind=checklist&id=au-651&have=A,B
 * GET  /api/ops?kind=routines                  -> routines with due state
 * POST /api/ops  { kind:"routine-run", id, cases? }  -> a draft digest, never sent
 * POST /api/ops  { kind:"run-log", routineId, summary } -> stored in Neon
 */
export const Route = createFileRoute('/api/ops')({
  server: {
    handlers: {
      GET: async ({ request }: any) => {
        const url = new URL(request.url)
        const kind = url.searchParams.get('kind') || 'workflows'

        if (kind === 'checklist') {
          const id = url.searchParams.get('id') || ''
          const have = (url.searchParams.get('have') || '').split(',').filter(Boolean)
          const wf = findWorkflow(id)
          if (!wf) return Response.json({ ok: false, error: 'Unknown workflow' }, { status: 404 })
          return Response.json({ ok: true, id, readiness: readiness(wf, have), checklist: checklistText(wf, have) })
        }

        if (kind === 'routines') {
          const now = new Date()
          return Response.json({
            ok: true,
            routines: DEFAULT_ROUTINES.map((r) => ({ ...r, due: isDue(r, now), nextRun: nextRun(r, now).toISOString() })),
          })
        }

        return Response.json({
          ok: true,
          count: COUNTRY_WORKFLOWS.length,
          workflows: COUNTRY_WORKFLOWS.map((w) => ({
            id: w.id, country: w.country, flag: w.flag, visa: w.visa, purpose: w.purpose,
            steps: w.steps.length, documents: w.documents.length, stale: w.stale ?? null, source: w.source,
          })),
        })
      },

      POST: async ({ request }: any) => {
        let body: any
        try {
          body = await request.json()
        } catch {
          return Response.json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
        }

        if (body?.kind === 'routine-run') {
          const routine = DEFAULT_ROUTINES.find((r) => r.id === body.id)
          if (!routine) return Response.json({ ok: false, error: 'Unknown routine' }, { status: 404 })
          const result = runRoutine(routine, { cases: Array.isArray(body.cases) ? body.cases : [] })
          return Response.json({ ok: true, result, text: resultText(result), sent: false })
        }

        if (body?.kind === 'run-log') {
          if (!neonReady()) return Response.json({ ok: false, error: 'No permanent base' }, { status: 503 })
          const r = await sql(
            'insert into routine_runs (routine_id, summary, quiet) values ($1,$2,$3) returning id, ran_at',
            [String(body.routineId ?? '').slice(0, 80), String(body.summary ?? '').slice(0, 4000), Boolean(body.quiet)]
          )
          if (!r.ok) return Response.json({ ok: false, error: r.error }, { status: 500 })
          return Response.json({ ok: true, base: 'neon', row: r.rows[0] ?? null }, { status: 201 })
        }

        return Response.json({ ok: false, error: 'Unknown kind' }, { status: 400 })
      },
    },
  },
})
