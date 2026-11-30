const encoder = new TextEncoder()
export const lifetimeSeconds = 60

export async function digest(body) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(body)))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('')
}

async function signingKey(secret) {
  if (!secret || secret.length < 43) throw new Error('Signing secret unavailable')
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export async function authorizeOperation({ access, secret, body, now = Math.floor(Date.now() / 1000) }) {
  if (access?.authenticated !== true || access.status !== 'active' ||
      !Array.isArray(access.permissions) || !access.permissions.includes('content.publish') ||
      !Array.isArray(access.roles) || !access.roles.some(role => role.role === 'superadmin' && role.city_id === null) ||
      (access.mfa_required && access.aal !== 'aal2')) return null

  const nonce = crypto.randomUUID()
  const timestamp = String(now)
  const message = await signatureInput(timestamp, nonce, body)
  const signature = await crypto.subtle.sign('HMAC', await signingKey(secret), message)
  return { 'x-central-time': timestamp, 'x-central-operation': nonce, 'x-central-signature': btoa(String.fromCharCode(...new Uint8Array(signature))) }
}

async function signatureInput(timestamp, nonce, body) {
  return encoder.encode(`guia-saude-central-lab/v1\nPOST\n/operation\n${timestamp}\n${nonce}\n${await digest(body)}`)
}

export async function verifyOperation({ headers, secret, body, now = Math.floor(Date.now() / 1000) }) {
  const timestamp = headers.get('x-central-time')
  const nonce = headers.get('x-central-operation')
  const signature = headers.get('x-central-signature')
  if (!/^\d{10}$/.test(timestamp ?? '') || !/^[a-f0-9-]{36}$/.test(nonce ?? '') ||
      !/^[A-Za-z0-9+/]{43}=$/.test(signature ?? '') ||
      Number(timestamp) > now || Number(timestamp) + lifetimeSeconds <= now) return null

  const valid = await crypto.subtle.verify('HMAC', await signingKey(secret),
    Uint8Array.from(atob(signature), value => value.charCodeAt(0)), await signatureInput(timestamp, nonce, body))
  return valid ? nonce : null
}
