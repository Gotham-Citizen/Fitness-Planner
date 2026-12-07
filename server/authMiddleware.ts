import type { NextFunction, Request, Response } from 'express'

import { tokensMatch, verifyToken } from './auth.js'
import { CSRF_COOKIE, getCookie, SESSION_COOKIE } from './cookies.js'
import db from './db.js'

/** Where the session token came from on this request. */
type TokenSource = 'cookie' | 'bearer'

/** Fields these middlewares attach to the Express request. */
type AuthRequest<P> = Request<P> & { userId?: string; authSource?: TokenSource | null }

interface ReadToken {
  token: string | null
  source: TokenSource | null
}

// The middlewares stay generic in the route's params so Express can still infer
// each route's own params (`{ id: string }`) instead of the ParamsDictionary
// fallback, where every param would widen to `string | string[]`.
const asAuthRequest = <P>(req: Request<P>): AuthRequest<P> => req as AuthRequest<P>

const readToken = <P>(req: Request<P>): ReadToken => {
  const cookieToken = getCookie(req, SESSION_COOKIE)
  if (cookieToken) return { token: cookieToken, source: 'cookie' }
  const header = req.headers.authorization || ''
  if (header.startsWith('Bearer ')) return { token: header.slice(7), source: 'bearer' }
  return { token: null, source: null }
}

const resolveUser = async <P>(req: Request<P>): Promise<string | null> => {
  const { token, source } = readToken(req)
  if (!token) return null
  try {
    const { userId, version } = await verifyToken(token)
    if (!userId) return null
    // A token survives only while its version matches the user's current one.
    // This makes logout (and account deletion) a real server-side revocation.
    const currentVersion = await db.getUserTokenVersion(userId)
    if (currentVersion === null || currentVersion !== version) return null
    const authRequest = asAuthRequest<P>(req)
    authRequest.userId = userId
    authRequest.authSource = source
    return userId
  } catch {
    return null
  }
}

export async function requireAuth<P>(req: Request<P>, res: Response, next: NextFunction): Promise<void> {
  const userId = await resolveUser(req)
  if (!userId) {
    res.status(401).json({ error: 'Authentication required' })
    return
  }
  next()
}

// Attaches req.userId when a valid session is present; otherwise continues
// anonymously. Used for endpoints that serve extra per-user data.
export async function optionalAuth<P>(req: Request<P>, _res: Response, next: NextFunction): Promise<void> {
  await resolveUser(req)
  next()
}

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

// Double-submit CSRF check for cookie-authenticated state changes. An explicit
// Bearer token is not browser-ambient, so legacy API clients stay compatible;
// whenever a session cookie is present, the header is mandatory.
export function requireCsrf<P>(req: Request<P>, res: Response, next: NextFunction): void {
  if (!UNSAFE_METHODS.has(req.method)) return next()
  const hasSessionCookie = Boolean(getCookie(req, SESSION_COOKIE))
  const hasBearer = /^Bearer\s+\S/i.test(String(req.headers.authorization ?? ''))
  if (!hasSessionCookie && hasBearer) return next()
  const cookie = getCookie(req, CSRF_COOKIE)
  const header = String(req.get('x-csrf-token') ?? req.headers['x-csrf-token'] ?? '')
  if (!cookie || !header || !tokensMatch(cookie, header)) {
    res.status(403).json({ error: 'CSRF token missing or invalid' })
    return
  }
  next()
}
