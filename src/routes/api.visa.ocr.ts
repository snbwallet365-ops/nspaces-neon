import { createFileRoute } from '@tanstack/react-router'

/**
 * Passport OCR route.
 *
 * The provider key stays on the server. When no OCR provider is configured the
 * route answers 501 with a clear message instead of pretending to read the file,
 * and the UI falls back to manual entry with admin confirmation.
 */
export const Route = createFileRoute('/api/visa/ocr')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = String(
          process.env['GEMINI_API_KEY'] || process.env['GEMINI_API_KEY_7'] || process.env['GOOGLE_API_KEY'] || ''
        ).trim()
        if (!key) {
          return Response.json(
            { ok: false, provider: 'none', error: 'No OCR provider configured on the server. Add GEMINI_API_KEY in secrets, or enter the passport data manually and confirm it.' },
            { status: 501 }
          )
        }

        let file: File | null = null
        try {
          const form = await request.formData()
          const f = form.get('file')
          if (f instanceof File) file = f
        } catch {
          return Response.json({ ok: false, provider: 'none', error: 'Invalid upload' }, { status: 400 })
        }
        if (!file) return Response.json({ ok: false, provider: 'none', error: 'file is required' }, { status: 400 })
        if (file.size > 8 * 1024 * 1024) return Response.json({ ok: false, provider: 'none', error: 'File is larger than 8MB' }, { status: 413 })
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
          return Response.json({ ok: false, provider: 'none', error: 'Upload a JPEG, PNG or WEBP image of the passport bio page' }, { status: 415 })
        }

        const bytes = new Uint8Array(await file.arrayBuffer())
        let binary = ''
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!)
        const base64 = btoa(binary)

        const model = String(process.env['VISA_OCR_MODEL'] || 'gemini-2.5-flash').trim()
        const prompt =
          'Read this passport bio page. Reply with JSON only, no prose: ' +
          '{"surname":{"value":"","confidence":"high|medium|low"},"givenNames":{},"passportNumber":{},"nationality":{},"dateOfBirth":{},"expiryDate":{},"mrz":{}}. ' +
          'Use ISO dates (YYYY-MM-DD). If a field is unreadable leave its value empty and set confidence to low. Never guess.'

        const upstream = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: file.type, data: base64 } }] }],
              generationConfig: { temperature: 0, responseMimeType: 'application/json' },
            }),
          }
        )

        if (!upstream.ok) {
          const detail = await upstream.text().catch(() => '')
          return Response.json(
            { ok: false, provider: model, error: `OCR provider returned ${upstream.status}. ${detail.slice(0, 200)}` },
            { status: 502 }
          )
        }

        const payload: any = await upstream.json().catch(() => ({}))
        const text = payload?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).filter(Boolean).join('') ?? ''
        try {
          const parsed = JSON.parse(text)
          return Response.json({ ok: true, provider: model, fields: parsed, needsConfirmation: true })
        } catch {
          return Response.json({ ok: false, provider: model, error: 'OCR reply was not valid JSON. Enter the passport data manually.' }, { status: 502 })
        }
      },
    },
  },
})
