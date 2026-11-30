import { authenticated } from './catalog-transfer.mjs'

const hash = /^[a-f0-9]{64}$/
const reply = (status, value = {}) => Response.json(value, { status, headers: { 'cache-control': 'no-store' } })

export async function buildJob(request, storage, env, catalogExists) {
  const method = request.method
  if (!['GET', 'POST', 'PUT'].includes(method)) return reply(405)
  const secret = method === 'POST' ? env.CENTRAL_CATALOG_WRITE_SECRET : env.CENTRAL_CATALOG_READ_SECRET
  if (!await authenticated(request, secret)) return reply(401)

  if (method === 'GET') {
    const pending = await storage.get('pendingBuild')
    return pending ? reply(200, pending) : reply(404)
  }

  // Inputs are carried in fixed-length headers so this endpoint never consumes a request body.
  const sha256 = request.headers.get('x-catalog-sha256')
  if (!hash.test(sha256 ?? '')) return reply(400)

  if (method === 'PUT') {
    const result = request.headers.get('x-build-result')
    if (!['ready', 'failed'].includes(result)) return reply(400)
    const receipt = await storage.transaction(async txn => {
      const pending = await txn.get('pendingBuild')
      if (pending?.sha256 !== sha256 || pending.id !== request.headers.get('x-build-job-id')) return null
      if (result === 'ready') await txn.put('lastBuilt', { ...pending, completedAt: new Date().toISOString() })
      await txn.delete('pendingBuild')
      return { sha256, state: result }
    })
    return receipt ? reply(200, receipt) : reply(409)
  }

  const hook = env.CENTRAL_LAB_BUILD_HOOK
  // This project has only the dedicated laboratory account and a fixed branch hook.
  if (!/^https:\/\/api\.cloudflare\.com\/client\/v4\/pages\/webhooks\/deploy_hooks\/[a-f0-9-]{36}$/.test(hook ?? '')) return reply(503)
  if (!await catalogExists(sha256)) return reply(422)

  const job = await storage.transaction(async txn => {
    if (await txn.get('pendingBuild')) return null
    const current = { sha256, id: crypto.randomUUID(), createdAt: new Date().toISOString() }
    await txn.put('pendingBuild', current)
    return current
  })
  if (!job) return reply(409)
  let upstreamStatus
  try {
    const dispatched = await fetch(hook, { method: 'POST', body: '', redirect: 'manual', signal: AbortSignal.timeout(8000) })
    upstreamStatus = dispatched.status
    if (dispatched.ok) return reply(202, { ...job, state: 'queued' })
  } catch {
    // A timeout can occur after the platform accepts the request. Retain the reservation
    // to prevent a second build from reading a different catalog.
  }
  return reply(502, { ...job, state: 'dispatch_unconfirmed', upstreamStatus })
}
