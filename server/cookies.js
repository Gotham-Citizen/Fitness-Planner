// Cookie parsing/serialization shared by auth routes and middleware.
// Workers + Express-style req/res are used directly; no cookie-parser dependency.

import { env } from 'cloudflare:workers'

const setting = (name) => env?.[name] ?? process.env[name]

export const SESSION_COOKIE = 'fitplan_session'
export const CSRF_COOKIE = 'fitplan_csrf'

export const parseCookies = (header = '') => {
  const jar = {}
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    const name = part.slice(0, index).trim()
    if (!name) continue
    try {
      jar[name] = decodeURIComponent(part.slice(index + 1).trim())
    } catch {
      jar[name] = part.slice(index + 1).trim()
    }
  }
  return jar
}

export const getCookie = (req, name) => parseCookies(req.headers?.cookie)[name] ?? null

// Cookies must be Secure in production. Plain http is only allowed for local
// development (or with an explicit COOKIE_SECURE=off override).
export const isSecureRequest = (req) => {
  const override = String(setting('COOKIE_SECURE') ?? '').toLowerCase()
  if (override === 'off') return false
  if (override === 'on') return true
  const forwarded = String(req.get?.('x-forwarded-proto') ?? req.headers?.['x-forwarded-proto'] ?? '')
    .split(',')[0]
    .trim()
    .toLowerCase()
  if (forwarded === 'https') return true
  // Cloudflare sets Cf-Visitor on every request; use it when the proxy does
  // not add X-Forwarded-Proto (e.g. Workers' nodejs_compat HTTP handler).
  try {
    const visitor = req.get?.('cf-visitor') ?? req.headers?.['cf-visitor']
    if (visitor && JSON.parse(visitor).scheme === 'https') return true
  } catch {
    // Malformed header — fall through to the other signals.
  }
  return Boolean(req.secure)
}

// SameSite=Lax is the secure default. Cross-origin frontends (e.g. GitHub
// Pages + workers.dev) need None + Secure and an exact CORS allowlist.
export const cookieSameSite = () => {
  const value = String(setting('SESSION_SAME_SITE') ?? 'Lax').trim().toLowerCase()
  return value === 'none' ? 'None' : 'Lax'
}

export const serializeCookie = (name, value, { maxAge = null, httpOnly = false, secure = true, sameSite = cookieSameSite() } = {}) => {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/']
  if (maxAge !== null) parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`)
  if (httpOnly) parts.push('HttpOnly')
  if (secure) parts.push('Secure')
  // Browsers reject SameSite=None without Secure; keep plain-http dev usable.
  const effectiveSameSite = sameSite === 'None' && !secure ? 'Lax' : sameSite
  if (effectiveSameSite) parts.push(`SameSite=${effectiveSameSite}`)
  // CHIPS: cross-site cookies (GitHub Pages -> workers.dev) are otherwise
  // dropped by browsers that partition or block third-party cookies.
  if (effectiveSameSite === 'None' && secure) parts.push('Partitioned')
  return parts.join('; ')
}

export const clearCookie = (name, secure = true) => serializeCookie(name, '', { maxAge: 0, secure })
