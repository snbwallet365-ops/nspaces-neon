import { createFileRoute } from '@tanstack/react-router'

/**
 * Base44 Superagent bridge — talks to a Base44 agent with the owner's key kept
 * server-side and answers in the OpenAI chat-completions shape the app already
 * speaks, so "Base44 Superagent" behaves like any other engine in the picker.
 */

const BASE = (process.env['BASE44_API_BASE'] || 'https://base44.app').replace(/\/$/, '')
const AGENT = process.env['BASE44_AGENT_ID'] || ''

type Msg = { role: string; content: string }

async function b44(path: string, init?: RequestInit) {
  const key = process.env['BASE44_API_KEY']
  if (!key) throw new Error('BASE44_API_KEY is not set on the server')
  const r = await fetch(`${BASE}/api/agents/${AGENT}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init?.headers || {}) },
  })
  const text = await r.text()
  let data: any = null
  try { data = JSON.parse(text) } catch { data = { raw: text } }
  if (!r.ok) throw new Error(data?.message || data?.error_type || `Base44 error ${r.status}`)
  return data
}

async function conversationId(): Promise<string> {
  const list = await b44('/conversations')
  if (Array.isArray(list) && list[0]?.id) return list[0].id
  const created = await b44('/conversations', { method: 'POST', body: JSON.stringify({}) })
  if (created?.id) return created.id
  throw new Error('Could not open a Base44 conversation')
}

export const Route = createFileRoute('/api/base44-agent')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          if (!AGENT) throw new Error('BASE44_AGENT_ID is not set on the server')
          const body = (await request.json()) as { messages?: Msg[] }
          const msgs = Array.isArray(body.messages) ? body.messages : []
          const lastUser = [...msgs].reverse().find((m) => m.role === 'user')
          if (!lastUser) return Response.json({ error: 'a user message is required' }, { status: 400 })

          const id = await conversationId()
          const reply = await b44(`/conversations/${id}/messages`, {
            method: 'POST',
            body: JSON.stringify({ content: String(lastUser.content || '') }),
          })
          return Response.json({
            id: `b44-${reply?.id ?? Date.now()}`,
            object: 'chat.completion',
            model: 'base44-superagent',
            choices: [{ index: 0, message: { role: 'assistant', content: String(reply?.content ?? '') }, finish_reason: 'stop' }],
          })
        } catch (e) {
          return Response.json({ error: { message: (e as Error).message } }, { status: 500 })
        }
      },
    },
  },
})
