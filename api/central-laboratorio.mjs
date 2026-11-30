import { authorizeOperation } from '../lab/central/protocol.mjs'

const executor = 'https://guia-saude-central-auth-lab.guia-sa-de-laborat-rio.workers.dev/operation'
const fixtures = {
  publish: { action: 'publish', revision: 'synthetic-v2', expectedRevision: 'synthetic-v1' },
  rollback: { action: 'rollback', revision: 'synthetic-v1', expectedRevision: 'synthetic-v2' },
}

export default {
  async fetch(request) {
    const { VERCEL_ENV, VERCEL_URL, CENTRAL_SIGNING_SECRET,
      NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } = process.env
    const previewOrigin = `https://${VERCEL_URL}`
    const reply = (status, data = {}) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } })
    if (VERCEL_ENV !== 'preview' || !/^https:\/\/[a-z0-9-]+-analizai\.vercel\.app$/.test(previewOrigin) ||
        new URL(request.url).origin !== previewOrigin) return reply(404)
    if (request.method !== 'POST') return reply(405)
    if (request.headers.get('origin') !== previewOrigin) return reply(403)

    const authorization = request.headers.get('authorization')
    if (!/^Bearer [\w.-]+$/.test(authorization ?? '')) return reply(401)
    if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(NEXT_PUBLIC_SUPABASE_URL ?? '') ||
        !NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_') ||
        !CENTRAL_SIGNING_SECRET || CENTRAL_SIGNING_SECRET.length < 43) return reply(503)

    const action = new URL(request.url).searchParams.get('action')
    if (!Object.hasOwn(fixtures, action)) return reply(400)
    const fixture = fixtures[action]
    try {
      const access = await fetch(NEXT_PUBLIC_SUPABASE_URL + '/rest/v1/rpc/my_access', {
        method: 'POST',
        headers: { authorization, apikey: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, 'content-type': 'application/json' },
        body: '{}',
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      })
      if (access.status === 401 || access.status === 403) return reply(access.status)
      if (!access.ok) return reply(502)

      const body = JSON.stringify(fixture)
      const headers = await authorizeOperation({ access: await access.json(), secret: CENTRAL_SIGNING_SECRET, body })
      if (!headers) return reply(403)
      const result = await fetch(executor, { method: 'POST', headers, body, redirect: 'error', signal: AbortSignal.timeout(8000) })
      if (result.status === 409) return reply(409)
      if (!result.ok || (await result.json()).revision !== fixture.revision) return reply(502)
      return reply(200, { revision: fixture.revision })
    } catch {
      return reply(502)
    }
  },
}
