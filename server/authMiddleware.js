import { verifyToken, tokensMatch } from './auth.js'
import { getCookie, SESSION_COOKIE, CSRF_COOKIE } from './cookies.js'
import db from './db.js'

const readToken = (req) => {
  const cookieToken = getCookie(req, SESSION_COOKIE)
  if (cookieToken) return { token: cookieToken, source: 'cookie' }
  const header = req.headers.authorization || ''
  if (header.startsWith('Bearer ')) return { token: header.slice(7), source: 'bearer' }
  return { token: null, source: null }
}

const resolveUser = async (req) => {
  const { token, source } = readToken(req)
  if (!token) return null
  try {
    const { userId, version } = await verifyToken(token)
    if (!userId) return null
    // A token survives only while its version matches the user's current one.
    // This makes logout (and account deletion) a real server-side revocation.
    const currentVersion = await db.getUserTokenVersion(userId)
    if (currentVersion === null || currentVersion !== version) return null
    req.userId = userId
    req.authSource = source
    return userId
  } catch {
    return null
  }
}

export async function requireAuth(req, res, next) {
  const userId = await resolveUser(req)
  if (!userId) {
    return res.status(401).json({ error: 'Authentication required' })
  }
  next()
}

// Attaches req.userId when a valid session is present; otherwise continues
// anonymously. Used for endpoints that serve extra per-user data.
export async function optionalAuth(req, _res, next) {
  await resolveUser(req)
  next()
}

// Double-submit CSRF check for cookie-authenticated state changes. An explicit
// Bearer token is not browser-ambient, so legacy API clients stay compatible;
// whenever a session cookie is present, the header is mandatory.
export function requireCsrf(req, res, next) {
  const unsafe = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)
  if (!unsafe) return next()
  const hasSessionCookie = Boolean(getCookie(req, SESSION_COOKIE))
  const hasBearer = /^Bearer\s+\S/i.test(String(req.headers.authorization ?? ''))
  if (!hasSessionCookie && hasBearer) return next()
  const cookie = getCookie(req, CSRF_COOKIE)
  const header = String(req.get?.('x-csrf-token') ?? req.headers?.['x-csrf-token'] ?? '')
  if (!cookie || !header || !tokensMatch(cookie, header)) {
    return res.status(403).json({ error: 'CSRF token missing or invalid' })
  }
  next()
}
