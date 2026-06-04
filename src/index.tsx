import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { renderer } from './renderer'
import { getModels } from './models'
import type { Bindings, ChatRequestBody } from './types'

const app = new Hono<{ Bindings: Bindings }>()

app.use('/api/*', cors())
app.use('/api/*', logger())
app.use(renderer)

app.get('/api/models', async (c) => {
  const force = c.req.query('refresh') === '1'
  const { models, source, cached } = await getModels(c.env, force)
  return c.json({
    object: 'list',
    source,
    cached,
    configured: Boolean(c.env.CLOUDFLARE_ACCOUNT_ID && c.env.CLOUDFLARE_API_TOKEN),
    count: models.length,
    data: models
  })
})

app.get('/api/status', (c) => {
  return c.json({
    ok: true,
    configured: Boolean(c.env.CLOUDFLARE_ACCOUNT_ID && c.env.CLOUDFLARE_API_TOKEN),
    time: new Date().toISOString()
  })
})

app.post('/api/chat', async (c) => {
  const accountId = c.env.CLOUDFLARE_ACCOUNT_ID
  const token = c.env.CLOUDFLARE_API_TOKEN

  if (!accountId || !token) {
    return c.json(
      {
        error: 'not_configured',
        message:
          'Server is not configured with Cloudflare credentials. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN as secrets.'
      },
      503
    )
  }

  let body: ChatRequestBody
  try {
    body = await c.req.json<ChatRequestBody>()
  } catch {
    return c.json({ error: 'bad_request', message: 'Invalid JSON body' }, 400)
  }

  if (!body.model || !Array.isArray(body.messages) || body.messages.length === 0) {
    return c.json({ error: 'bad_request', message: 'model and messages are required' }, 400)
  }

  const stream = body.stream !== false

  const upstreamUrl = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/chat/completions`
  const payload: Record<string, unknown> = {
    model: body.model,
    messages: body.messages,
    stream
  }
  if (typeof body.temperature === 'number') payload.temperature = body.temperature
  if (typeof body.max_tokens === 'number') payload.max_tokens = body.max_tokens
  if (stream) payload.stream_options = { include_usage: true }

  let upstream: Response
  try {
    upstream = await fetch(upstreamUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    })
  } catch (err: any) {
    console.error('[chat] Upstream fetch error:', err)
    return c.json({ error: 'upstream_unreachable', message: String(err?.message || err) }, 502)
  }

  if (!upstream.ok) {
    const text = await upstream.text().catch(() => '')
    console.error(`[chat] Upstream error ${upstream.status}:`, text.slice(0, 500))
    let userMessage = `Cloudflare API error (${upstream.status})`
    try {
      const errJson = JSON.parse(text)
      if (errJson.errors?.[0]?.message) userMessage = errJson.errors[0].message
      else if (errJson.error?.message) userMessage = errJson.error.message
    } catch {}
    return c.json(
      { error: 'upstream_error', status: upstream.status, message: userMessage },
      upstream.status as any
    )
  }

  if (!stream) {
    const json = await upstream.json()
    return c.json(json as any)
  }

  return new Response(upstream.body, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    }
  })
})

app.get('/', (c) => {
  return c.render(<div id="app-root" />)
})

export default app
