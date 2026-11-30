export const catalogPath = /^\/catalog\/([a-f0-9]{64})$/
const maxBytes = 1024 * 1024

async function readCatalog(request) {
  const reader = request.body?.getReader()
  if (!reader) return null
  const chunks = []
  let length = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.byteLength
    if (length > maxBytes) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(length)
  let start = 0
  for (const chunk of chunks) {
    bytes.set(chunk, start)
    start += chunk.byteLength
  }
  return bytes
}

export async function authenticated(request, secret) {
  if (!/^[a-f0-9]{64}$/.test(secret ?? '')) return false
  const supplied = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization') ?? '')?.[1]
  if (!supplied) return false
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
  const message = encoder.encode('guia-saude/catalog-transfer/v1')
  const suppliedKey = await crypto.subtle.importKey('raw', encoder.encode(supplied), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return crypto.subtle.verify('HMAC', key, await crypto.subtle.sign('HMAC', suppliedKey, message), message)
}

export async function transferCatalog(request, storage, env, sha256) {
  const headers = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' }
  const respond = (status, body = null, extras = {}) => new Response(body, { status, headers: { ...headers, ...extras } })
  if (request.method !== 'PUT' && request.method !== 'GET') return respond(405)
  const secret = request.method === 'PUT' ? env.CENTRAL_CATALOG_WRITE_SECRET : env.CENTRAL_CATALOG_READ_SECRET
  if (!await authenticated(request, secret)) return respond(401)

  const sql = storage.sql
  sql.exec('CREATE TABLE IF NOT EXISTS catalog (id INTEGER PRIMARY KEY, bytes BLOB NOT NULL)')
  if (request.method === 'GET') {
    const bytes = sql.exec('SELECT bytes FROM catalog WHERE id = 1').toArray()[0]?.bytes
    if (!bytes) return respond(404)
    return respond(200, bytes, { 'content-type': 'application/json', 'x-central-sha256': sha256 })
  }

  const bytes = await readCatalog(request)
  if (!bytes) return respond(413)
  const actual = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('')
  if (actual !== sha256) return respond(422)

  // SQLite's key-value API has a smaller value limit than this catalog transport.
  // The SQL BLOB is stored as one immutable object addressed by its SHA-256.
  sql.exec('INSERT OR IGNORE INTO catalog VALUES (1, ?)', bytes.buffer)
  return respond(204)
}
