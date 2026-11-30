import { captureCatalog } from '../scripts/capture-public-catalog.mjs'
import { authorizeOperation, digest } from '../lab/central/protocol.mjs'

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
    const catalogAction = action === 'review' || action === 'freeze'
    if (!catalogAction && !Object.hasOwn(fixtures, action)) return reply(400)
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

      const operator = await access.json()
      const body = JSON.stringify(fixture ?? { action })
      const headers = await authorizeOperation({ access: operator, secret: CENTRAL_SIGNING_SECRET, body })
      if (!headers) return reply(403)
      if (catalogAction) {
        const catalog = await captureCatalog(new URL('/rest/v1', NEXT_PUBLIC_SUPABASE_URL), NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
        const snapshot = JSON.stringify(catalog) + '\n'
        const sha256 = await digest(snapshot)
        const counts = Object.fromEntries(Object.entries(catalog).map(([name, rows]) => [name, rows.length]))
        if (action === 'review') return reply(200, { sha256, counts })
        if (request.headers.get('x-catalog-sha256') !== sha256) return reply(409)
        const uploadSecret = process.env.CENTRAL_CATALOG_WRITE_SECRET
        if (!/^[a-f0-9]{64}$/.test(uploadSecret ?? '')) return reply(503)
        const archive = await fetch(new URL('/catalog/' + sha256, executor), {
          method: 'PUT', body: snapshot, headers: { authorization: 'Bearer ' + uploadSecret },
          redirect: 'error', signal: AbortSignal.timeout(8000),
        })
        if (archive.status !== 204) return reply(502)
        if (process.env.CENTRAL_LAB_AUTOMATIC_BUILD !== '1') return reply(200, { sha256, counts })
        const build = await fetch(new URL('/build-job', executor), {
          method: 'POST', headers: { authorization: 'Bearer ' + uploadSecret, 'x-catalog-sha256': sha256 },
          redirect: 'error', signal: AbortSignal.timeout(12000),
        })
        if (build.status === 409) return reply(409)
        if (build.status !== 202) return reply(502)
        const job = await build.json()
        return reply(202, { sha256, counts, jobId: job.id })
      }
      const result = await fetch(executor, { method: 'POST', headers, body, redirect: 'error', signal: AbortSignal.timeout(8000) })
      if (result.status === 409) return reply(409)
      if (!result.ok || (await result.json()).revision !== fixture.revision) return reply(502)
      return reply(200, { revision: fixture.revision })
    } catch {
      return reply(502)
    }
  },
}
