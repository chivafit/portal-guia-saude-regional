import { DurableObject } from 'cloudflare:workers'
import { lifetimeSeconds, verifyOperation } from './protocol.mjs'

function reply(status, data) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } })
}

export default {
  fetch(request, env) {
    if (new URL(request.url).pathname !== '/operation' || request.method !== 'POST') return reply(404, {})
    return env.CENTRAL.get(env.CENTRAL.idFromName('publicacao-sintetica')).fetch(request)
  },
}

export class CentralLab extends DurableObject {
  async fetch(request) {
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

    const storage = this.ctx.storage
    const sql = storage.sql
    return storage.transactionSync(() => {
      sql.exec('CREATE TABLE IF NOT EXISTS operations (nonce TEXT PRIMARY KEY, expires_at INTEGER NOT NULL)')
      sql.exec('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, revision TEXT NOT NULL)')
      sql.exec('DELETE FROM operations WHERE expires_at <= ?', now)
      const inserted = sql.exec('INSERT OR IGNORE INTO operations VALUES (?, ?) RETURNING nonce', nonce, now + lifetimeSeconds).toArray()
      if (!inserted.length) return reply(409, { error: 'authorization_used' })

      const active = sql.exec('SELECT revision FROM state WHERE id = 1').toArray()[0]?.revision ?? 'synthetic-v1'
      if (active !== expectedRevision) return reply(409, { error: 'revision_changed', active })
      sql.exec('INSERT INTO state VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET revision = excluded.revision', revision)
      return reply(200, { revision })
    })
  }
}
