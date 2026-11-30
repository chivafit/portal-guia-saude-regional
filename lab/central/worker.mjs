import { DurableObject } from 'cloudflare:workers'
import { buildJob } from './build-job.mjs'
import { catalogPath, transferCatalog } from './catalog-transfer.mjs'
import artifacts from './artifacts.json' with { type: 'json' }
import { digest, lifetimeSeconds, verifyOperation } from './protocol.mjs'

function reply(status, data) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } })
}

export default {
  fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path === '/build-job') return env.CENTRAL.get(env.CENTRAL.idFromName('build-job')).fetch(request)
    const catalog = catalogPath.exec(path)
    if (catalog) return env.CENTRAL.get(env.CENTRAL.idFromName('catalog:' + catalog[1])).fetch(request)
    if (!((path === '/operation' && request.method === 'POST') ||
          (path === '/' && request.method === 'GET'))) return reply(404, {})
    return env.CENTRAL.get(env.CENTRAL.idFromName('publicacao-sintetica')).fetch(request)
  },
}

export class CentralLab extends DurableObject {
  activeRevision() {
    const sql = this.ctx.storage.sql
    sql.exec('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, revision TEXT NOT NULL)')
    return sql.exec('SELECT revision FROM state WHERE id = 1').toArray()[0]?.revision ?? 'synthetic-v1'
  }

  async fetch(request) {
    const path = new URL(request.url).pathname
    if (path === '/build-job') {
      return buildJob(request, this.ctx.storage, this.env, async sha256 => {
        const target = this.env.CENTRAL.get(this.env.CENTRAL.idFromName('catalog:' + sha256))
        const response = await target.fetch(new URL('/catalog/' + sha256, request.url), {
          headers: { authorization: 'Bearer ' + this.env.CENTRAL_CATALOG_READ_SECRET },
        })
        await response.body?.cancel()
        return response.ok
      })
    }
    const catalog = catalogPath.exec(path)
    if (catalog) return transferCatalog(request, this.ctx.storage, this.env, catalog[1])
    if (request.method === 'GET') {
      const revision = this.activeRevision()
      const artifact = artifacts[revision]
      if (!artifact || await digest(artifact.html) !== artifact.sha256) return reply(503, {})
      return new Response(artifact.html, { headers: {
        'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
        'x-robots-tag': 'noindex, nofollow', 'x-central-revision': revision,
        'x-central-sha256': artifact.sha256,
      } })
    }

    // The lab accepts only two fixed fixture revisions and has no deployment credentials.
    const reader = request.body?.getReader()
    const decoder = new TextDecoder()
    let body = ''
    let bytes = 0
    if (!reader) return reply(400, {})
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > 512) {
        await reader.cancel()
        return reply(413, {})
      }
      body += decoder.decode(value, { stream: true })
    }
    body += decoder.decode()

    const now = Math.floor(Date.now() / 1000)
    const nonce = await verifyOperation({ headers: request.headers, secret: this.env.CENTRAL_SIGNING_SECRET, body, now })
    if (!nonce) return reply(401, {})
    let operation
    try {
      operation = JSON.parse(body)
    } catch {
      return reply(400, {})
    }
    const { action, revision, expectedRevision } = operation ?? {}
    const target = action === 'publish' ? 'synthetic-v2' : action === 'rollback' ? 'synthetic-v1' : null
    if (!target || revision !== target || expectedRevision !== (target === 'synthetic-v1' ? 'synthetic-v2' : 'synthetic-v1')) {
      return reply(400, {})
    }

    const artifact = artifacts[revision]
    if (!artifact || await digest(artifact.html) !== artifact.sha256) return reply(422, {})

    const storage = this.ctx.storage
    const sql = storage.sql
    return storage.transactionSync(() => {
      sql.exec('CREATE TABLE IF NOT EXISTS operations (nonce TEXT PRIMARY KEY, expires_at INTEGER NOT NULL)')
      sql.exec('DELETE FROM operations WHERE expires_at <= ?', now)
      const inserted = sql.exec('INSERT OR IGNORE INTO operations VALUES (?, ?) RETURNING nonce', nonce, now + lifetimeSeconds).toArray()
      if (!inserted.length) return reply(409, { error: 'authorization_used' })

      const active = this.activeRevision()
      if (active !== expectedRevision) return reply(409, { error: 'revision_changed', active })
      sql.exec('INSERT INTO state VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET revision = excluded.revision', revision)
      return reply(200, { revision })
    })
  }
}
