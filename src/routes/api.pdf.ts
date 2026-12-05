import { createFileRoute } from '@tanstack/react-router'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

/**
 * Visa document PDF generation. Returns a data URL so the app can preview it
 * inline and download the same bytes, with no second round trip.
 */
type Section = { heading?: string; lines?: string[] }

export const Route = createFileRoute('/api/pdf')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as { title?: string; subtitle?: string; sections?: Section[]; footer?: string }
          const title = String(body.title || 'Visa Document')
          const subtitle = String(body.subtitle || '')
          const sections = Array.isArray(body.sections) ? body.sections : []

          const pdf = await PDFDocument.create()
          const font = await pdf.embedFont(StandardFonts.Helvetica)
          const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
          let page = pdf.addPage([595, 842]) // A4
          let y = 792
          const left = 56
          const width = 595 - left * 2

          const wrap = (text: string, size: number, useBold = false) => {
            const f = useBold ? bold : font
            const words = text.split(/\s+/)
            const lines: string[] = []
            let cur = ''
            for (const w of words) {
              const next = cur ? `${cur} ${w}` : w
              if (f.widthOfTextAtSize(next, size) > width) { if (cur) lines.push(cur); cur = w } else cur = next
            }
            if (cur) lines.push(cur)
            return lines
          }
          const write = (text: string, size: number, opts?: { bold?: boolean; color?: [number, number, number]; gap?: number }) => {
            for (const line of wrap(text, size, opts?.bold)) {
              if (y < 70) { page = pdf.addPage([595, 842]); y = 792 }
              page.drawText(line, { x: left, y, size, font: opts?.bold ? bold : font, color: opts?.color ? rgb(...opts.color) : rgb(0.1, 0.1, 0.12) })
              y -= size + 5
            }
            y -= opts?.gap ?? 0
          }

          write(title, 20, { bold: true, gap: 2 })
          if (subtitle) write(subtitle, 10.5, { color: [0.35, 0.36, 0.42], gap: 8 })
          write(new Date().toISOString().slice(0, 10), 9, { color: [0.5, 0.51, 0.56], gap: 10 })

          for (const s of sections) {
            if (s?.heading) write(String(s.heading), 12.5, { bold: true, gap: 2 })
            for (const l of s?.lines ?? []) write(String(l), 10.5, { gap: 1 })
            y -= 8
          }
          if (body.footer) { y -= 6; write(String(body.footer), 8.5, { color: [0.55, 0.56, 0.6] }) }

          const bytes = await pdf.save()
          const b64 = Buffer.from(bytes).toString('base64')
          return Response.json({ ok: true, pages: pdf.getPageCount(), dataUrl: `data:application/pdf;base64,${b64}`, bytes: bytes.length })
        } catch (e) {
          return Response.json({ ok: false, error: (e as Error).message }, { status: 500 })
        }
      },
    },
  },
})
