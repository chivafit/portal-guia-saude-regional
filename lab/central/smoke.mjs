import assert from 'node:assert/strict'
import { authorizeOperation } from './protocol.mjs'

const endpoint = new URL('/operation', process.argv[2])
const secret = process.env.CENTRAL_SIGNING_SECRET
const access = {
  authenticated: true,
  status: 'active',
  permissions: ['content.publish'],
  roles: [{ role: 'superadmin', city_id: null }],
  mfa_required: true,
  aal: 'aal2',
}
const publish = JSON.stringify({ action: 'publish', revision: 'synthetic-v2', expectedRevision: 'synthetic-v1' })
const rollback = JSON.stringify({ action: 'rollback', revision: 'synthetic-v1', expectedRevision: 'synthetic-v2' })
const issue = (body, options = {}) => authorizeOperation({ access, secret, body, ...options })
const call = (headers, body = publish) => fetch(endpoint, { method: 'POST', headers, body, redirect: 'error' })

try {
  assert.equal(await issue(publish, { access: null }), null)
  assert.equal(await issue(publish, { access: { ...access, permissions: [] } }), null)
  assert.equal(await issue(publish, { access: { ...access, aal: 'aal1' } }), null)
  assert.equal(await issue(publish, { access: { ...access, roles: [{ role: 'superadmin', city_id: 'synthetic-city' }] } }), null)
  assert.equal((await call()).status, 401)
  const auth = await issue(publish)
  assert.equal((await call(auth, rollback)).status, 401)
  assert.equal((await call(await issue(publish, { now: Math.floor(Date.now() / 1000) - 60 }))).status, 401)
  assert.equal((await call(await issue(''), ' '.repeat(513))).status, 413)
  assert.equal((await call(await issue('{'), '{')).status, 400)
  const results = await Promise.all([call(auth), call(auth)])
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409])
  assert.deepEqual(await results.find(result => result.ok).json(), { revision: 'synthetic-v2' })
  assert.deepEqual(await results.find(result => !result.ok).json(), { error: 'authorization_used' })
  const stale = await call(await issue(publish))
  assert.deepEqual(await stale.json(), { error: 'revision_changed', active: 'synthetic-v2' })
  const restored = await call(await issue(rollback), rollback)
  assert.equal(restored.status, 200)
  assert.deepEqual(await restored.json(), { revision: 'synthetic-v1' })
  assert.equal((await call(auth)).status, 409)
  console.log('Autorização por papel e MFA, assinatura, validade, concorrência, uso único e retorno sintético aprovados.')
} catch (error) {
  console.error(error)
  process.exitCode = 1
}
