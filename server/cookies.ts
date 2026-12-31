// Cookie parsing/serialization shared by auth routes and middleware.
// Workers + Express-style req/res are used directly; no cookie-parser dependency.

import { env } from 'cloudflare:workers'

type CookieSetting = 'COOKIE_SECURE' | 'SESSION_SAME_SITE'

const envVars = env as unknown as Record<string, string | undefined>

const setting = (name: CookieSetting): string | undefined => envVars?.[name] ?? process.env[name]

// The request shape both Express and the Workers HTTP handler hand us. Spelling
// it out keeps this module free of an express dependency.
export interface CookieRequest {
  headers?: Record<string, string | string[] | undefined>
  get?: (name: string) => string | null | undefined
  secure?: boolean
}

export type SameSite = 'Lax' | 'None'

export interface CookieOptions {
  maxAge?: number | null
  httpOnly?: boolean
  secure?: boolean
  sameSite?: SameSite
}

export const SESSION_COOKIE = 'fitplan_session'
export const CSRF_COOKIE = 'fitplan_csrf'

export const parseCookies = (header: string | string[] | undefined = ''): Record<string, string> => {
  const jar: Record<string, string> = {}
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

// A header can arrive through req.get() (Express) or req.headers (plain object;
// some proxies repeat it, which lands as string[]).
const headerValue = (req: CookieRequest, name: string): string | undefined => {
  const viaGetter = req.get?.(name)
  if (typeof viaGetter === 'string') return viaGetter
  const raw = req.headers?.[name]
  return Array.isArray(raw) ? raw[0] : raw
}

export const getCookie = (req: CookieRequest, name: string): string | null =>
  parseCookies(req.headers?.cookie)[name] ?? null

// Cookies must be Secure in production. Plain http is only allowed for local
// development (or with an explicit COOKIE_SECURE=off override).
export const isSecureRequest = (req: CookieRequest): boolean => {
  const override = String(setting('COOKIE_SECURE') ?? '').toLowerCase()
  if (override === 'off') return false
  if (override === 'on') return true
  const forwarded = String(headerValue(req, 'x-forwarded-proto') ?? '')
    .split(',')[0]
    .trim()
    .toLowerCase()
  if (forwarded === 'https') return true
  // Cloudflare sets Cf-Visitor on every request; use it when the proxy does
  // not add X-Forwarded-Proto (e.g. Workers' nodejs_compat HTTP handler).
  const visitor = headerValue(req, 'cf-visitor')
  if (typeof visitor === 'string') {
    try {
      const parsed = JSON.parse(visitor) as { scheme?: string }
      if (parsed?.scheme === 'https') return true
    } catch {
      // Malformed header — fall through to the other signals.
    }
  }
  return Boolean(req.secure)
}

// SameSite=Lax is the secure default. Cross-origin frontends (the frontend
// Worker on workers.dev calling the API Worker) need None + Secure and an
// exact CORS allowlist.
export const cookieSameSite = (): SameSite => {
  const value = String(setting('SESSION_SAME_SITE') ?? 'Lax').trim().toLowerCase()
  return value === 'none' ? 'None' : 'Lax'
}

export const serializeCookie = (
  name: string,
  value: string,
  { maxAge = null, httpOnly = false, secure = true, sameSite = cookieSameSite() }: CookieOptions = {},
): string => {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/']
  if (maxAge !== null) parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`)
  if (httpOnly) parts.push('HttpOnly')
  if (secure) parts.push('Secure')
  // Browsers reject SameSite=None without Secure; keep plain-http dev usable.
  const effectiveSameSite = sameSite === 'None' && !secure ? 'Lax' : sameSite
  if (effectiveSameSite) parts.push(`SameSite=${effectiveSameSite}`)
  // CHIPS: cross-site cookies (frontend Worker -> API Worker) are otherwise
  // dropped by browsers that partition or block third-party cookies.
  if (effectiveSameSite === 'None' && secure) parts.push('Partitioned')
  return parts.join('; ')
}

export const clearCookie = (name: string, secure = true): string =>
  serializeCookie(name, '', { maxAge: 0, secure })
