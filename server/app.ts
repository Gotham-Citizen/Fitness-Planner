import { env as workerEnv } from 'cloudflare:workers'
import express from 'express'
import type { NextFunction, Request as ExpressRequest, Response as ExpressResponse } from 'express'
import { Image } from 'imagescript'

import { MEME_MODES, normalizeGender, THEME_IDS } from '../shared/normalize.js'
import { createCsrfToken, createToken, hashPassword, verifyPassword } from './auth.js'
import { optionalAuth, requireAuth, requireCsrf } from './authMiddleware.js'
import {
  clearCookie,
  cookieSameSite,
  CSRF_COOKIE,
  getCookie,
  isSecureRequest,
  SESSION_COOKIE,
  serializeCookie,
} from './cookies.js'
import db, { normalizeQuestionnaire } from './db.js'
import type {
  ExerciseSettingsInput,
  ListSeedEntry,
  Prescription,
  UpdateExerciseInput,
  UserProfileUpdates,
} from './db.js'
import { getDatabase } from './pg.js'
import { broadcastRoom } from './realtime.js'
import { configuredApiOrigin, fetchSafe, validateFetchUrl } from './ssrf.js'
import { GENDERS, isPositiveNumber, isValidEmail } from './validate.js'

// Database queries run on the request-scoped Neon client (server/pg.ts);
// realtime binding and vars come from the Worker env.
type RealtimeEnv = NonNullable<Parameters<typeof broadcastRoom>[0]>
const runtimeEnv = workerEnv as unknown as Record<string, string | undefined>
const env = {
  get DB() {
    return getDatabase()
  },
  get CORS_ORIGIN() {
    return runtimeEnv.CORS_ORIGIN ?? process.env.CORS_ORIGIN
  },
  get PK_REALTIME() {
    return (workerEnv as unknown as RealtimeEnv).PK_REALTIME
  },
}

const GOALS = ['strength', 'muscle', 'fat_loss', 'general'] // 按你的问卷选项改
const EXPERIENCE = ['beginner', 'intermediate', 'advanced']
const BODYWEIGHT_UNITS = ['kg', 'lbs']
const SESSION_MAX_AGE_SECS = 7 * 24 * 60 * 60
const FRIEND_ERROR_STATUS: Record<string, number> = { FRIEND_SELF: 400, FRIEND_NOT_FOUND: 404, FRIEND_EXISTS: 409 }
const FEATURE_ERROR_STATUS: Record<string, number> = {
  PK_BAD_REQUEST: 400,
  PK_NOT_FOUND: 404,
  PK_FORBIDDEN: 403,
  PK_INVALID_STATE: 409,
  PK_CONFLICT: 409,
  INCOMPLETE_SETS: 400,
  EMPTY_SESSION: 400,
  INSUFFICIENT_ITEMS: 409,
  SHOP_BAD_ITEM: 400,
  SHOP_NOT_ENOUGH_POINTS: 409,
}

/** The coded-error fields a route branches on, read from an unknown throw. */
interface RouteError {
  code?: string
  message?: string
  existing?: { id: string; name: string }
  incompleteCount?: number
  incompleteIds?: string[]
}

const routeError = (err: unknown): RouteError =>
  err && typeof err === 'object' ? err as RouteError : {}

/** A membership test that also narrows a string to the list's union. */
const oneOf = <T extends string>(options: readonly T[], value: string): value is T =>
  (options as readonly string[]).includes(value)

/** A write just returned no row: a server bug, never a client error. */
const storedRow = <T>(row: T | null): T => {
  if (!row) throw new Error('a just-written row is missing')
  return row
}

// authMiddleware sets these on the request. They are not part of Express's
// Request type, so each route reads them through one narrowing helper.
const authedUserId = (req: ExpressRequest): string =>
  (req as ExpressRequest & { userId: string }).userId

const optionalUserId = (req: ExpressRequest): string | null => {
  const { userId } = req as ExpressRequest & { userId?: string }
  return userId ?? null
}

/** JSON bodies are untrusted: read them as an unknown-valued record. */
const bodyOf = (req: ExpressRequest): Record<string, unknown> => {
  const body: unknown = req.body
  return body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : {}
}

const optionalNumber = (value: unknown): number | null | undefined =>
  value === undefined ? undefined : value === null || value === '' ? null : Number(value)

const optionalString = (value: unknown): string | null | undefined =>
  value === undefined ? undefined : value === null ? null : String(value)

// Maps validated feature errors to JSON responses; returns null for unknown
// errors so the route can hand them to Express's 500 handler unchanged.
const sendFeatureError = (res: ExpressResponse, err: unknown): ExpressResponse | null => {
  const failure = routeError(err)
  const code = failure.code
  if (!code) return null
  const status = FEATURE_ERROR_STATUS[code]
  if (!status) return null
  const body: { error: string; code: string; incompleteCount?: number; incompleteIds?: string[] } = {
    error: failure.message ?? '',
    code,
  }
  if (code === 'INCOMPLETE_SETS' || code === 'EMPTY_SESSION') {
    body.incompleteCount = failure.incompleteCount ?? 0
    body.incompleteIds = failure.incompleteIds || []
  }
  return res.status(status).json(body)
}

const broadcastPkChange = (matchId: string, by: string): void =>
  broadcastRoom(env, `pk:${matchId}`, { type: 'changed', matchId, by })

const setSessionCookies = (req: ExpressRequest, res: ExpressResponse, token: string, csrfToken: string): void => {
  const options = { maxAge: SESSION_MAX_AGE_SECS, httpOnly: true, secure: isSecureRequest(req), sameSite: cookieSameSite() }
  res.setHeader('Set-Cookie', [
    serializeCookie(SESSION_COOKIE, token, options),
    serializeCookie(CSRF_COOKIE, csrfToken, options),
  ])
}

const clearSessionCookies = (req: ExpressRequest, res: ExpressResponse): void => {
  const secure = isSecureRequest(req)
  res.setHeader('Set-Cookie', [clearCookie(SESSION_COOKIE, secure), clearCookie(CSRF_COOKIE, secure)])
}

// A Host header is trusted only when it points at a local dev server, so a
// spoofed Host can never end up in a stored media URL.
const isLocalMediaHost = (req: ExpressRequest): boolean =>
  /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(String(req.get('host') ?? '').toLowerCase())

// An absolute media URL needs a configured origin or a local Host. Checked
// before the upload body is read, so a misconfigured origin answers 500 and
// stores nothing.
const hasMediaUrlOrigin = (req: ExpressRequest, configured: URL | null): boolean =>
  Boolean(configured) || isLocalMediaHost(req)

// Build absolute media URLs from configured origin, never from client-controlled
// Host / X-Forwarded-Proto headers. Local dev falls back to a localhost Host.
const buildMediaUrl = (
  req: ExpressRequest,
  id: string,
  configured: URL | null = configuredApiOrigin(),
): string => {
  const path = `/api/media/${encodeURIComponent(id)}`
  if (configured) return new URL(path, configured).toString()
  const host = String(req.get('host')).toLowerCase()
  return new URL(path, `${req.protocol}://${host}`).toString()
}

const isValidBodyweightForProfile = (value: unknown): boolean => {
  const n = Number(value)
  return Number.isFinite(n) && n > 20 && n < 400
}

/**
 * @cloudflare/workers-types declares `Buffer` as `any`, so bytes a route handles
 * are typed as a Uint8Array that can also be stringified with an encoding.
 */
interface EncodedBytes extends Uint8Array {
  toString(encoding?: string): string
}

/** express.raw() hands the route a Buffer; the request body is untyped. */
const toBytes = (value: unknown): EncodedBytes | null =>
  value instanceof Uint8Array ? value as EncodedBytes : null

/** Workers always exposes a default cache bucket; DOM's CacheStorage omits it. */
interface EdgeCache {
  match(key: Request): Promise<Response | undefined>
  put(key: Request, response: Response): Promise<void>
}

export function createApp() {
  const app = express()
  app.disable('x-powered-by')

  app.use((req, res, next) => {
    res.setHeader('Vary', 'Origin')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    res.setHeader('Cache-Control', 'no-store')
    // Exact origins only. "*" is never accepted for an authenticated API.
    // Resolved per request: cloudflare:workers env has no module-level context.
    const allowedOrigins = new Set(
      String(env.CORS_ORIGIN ?? process.env.CORS_ORIGIN ?? '')
        .split(',')
        .map((item) => item.trim().replace(/\/$/, ''))
        .filter(Boolean),
    )
    const origin = String(req.get('origin') ?? '')
    if (origin && allowedOrigins.has(origin.replace(/\/$/, ''))) {
      res.setHeader('Access-Control-Allow-Origin', origin.replace(/\/$/, ''))
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token, Authorization')
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
      res.setHeader('Access-Control-Max-Age', '600')
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
  })

  app.use(requireCsrf)
  app.use(express.json())

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true })
  })

  // --- Auth ---

  app.post('/api/auth/signup', async (req, res, next) => {
    try {
      const body = bodyOf(req)
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      const genderRaw = body.gender ?? null
      const gender = genderRaw === null ? null : String(genderRaw).trim().toLowerCase()
      const displayName = typeof body.name === 'string' ? body.name.trim().slice(0, 30) : ''
      if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required' })
      if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' })
      if (displayName.length < 2) return res.status(400).json({ error: 'Please enter your name (2-30 characters)' })
      if (gender !== null && !GENDERS.includes(gender)) {
        return res.status(400).json({ error: 'Gender must be male, female, or other' })
      }
      const bodyweight = Number(body.bodyweight)
      if (!isValidBodyweightForProfile(bodyweight)) {
        return res.status(400).json({ error: 'bodyweight must be between 20 and 400' })
      }
      const bodyweightUnit = String(body.bodyweightUnit || 'kg').toLowerCase()
      if (!BODYWEIGHT_UNITS.includes(bodyweightUnit)) {
        return res.status(400).json({ error: 'bodyweightUnit must be kg or lbs' })
      }
      const memeModeRaw = body.memeMode
      const memeMode = memeModeRaw == null ? 'off' : String(memeModeRaw).trim().toLowerCase()
      if (!oneOf(MEME_MODES, memeMode)) {
        return res.status(400).json({ error: 'memeMode must be off, cat, dog, or both' })
      }
      const languageRaw = body.language
      const language = languageRaw == null ? null : String(languageRaw).trim().toLowerCase()
      if (language !== null && language !== 'en' && language !== 'zh' && language !== 'es') {
        return res.status(400).json({ error: 'language must be en, zh, or es' })
      }
      // Survey answers collected in the signup wizard. Validated with the
      // same rules as the retake endpoint; bodyweight is required for every
      // signup so calorie estimates are available without a fallback.
      const questionnaireRaw = body.questionnaire ?? null
      let questionnaire = null
      if (questionnaireRaw != null) {
        try {
          questionnaire = normalizeQuestionnaire(questionnaireRaw)
        } catch (err) {
          return res.status(400).json({ error: (err as Error).message })
        }
      }
      const existing = await db.getUserByEmail(email)
      if (existing) return res.status(409).json({ error: 'Email already registered' })
      const passwordHash = await hashPassword(password)
      const user = storedRow(
        await db.createUser(email, passwordHash, gender, displayName, language, questionnaire, bodyweight, bodyweightUnit, memeMode),
      )
      const token = await createToken(user.id, 0)
      const csrfToken = createCsrfToken()
      setSessionCookies(req, res, token, csrfToken)
      res.status(201).json({ user, csrfToken })
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const body = bodyOf(req)
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ error: 'Email and password are required' })
      }
      const user = await db.getUserByEmail(email)
      if (!user || !(await verifyPassword(password, user.passwordHash ?? ''))) {
        return res.status(401).json({ error: 'Invalid email or password' })
      }
      const version = await db.getUserTokenVersion(user.id) ?? 0
      const token = await createToken(user.id, version)
      const csrfToken = createCsrfToken()
      setSessionCookies(req, res, token, csrfToken)
      // Same backfill as /auth/me: an old account may still have no code.
      const friendCode = user.friendCode ?? await db.ensureFriendCode(user.id)
      const safeUser = { id: user.id, email: user.email, name: user.name ?? null, createdAt: user.createdAt, gender: user.gender ?? null, bodyweight: user.bodyweight ?? null, bodyweightUnit: user.bodyweightUnit || 'kg', unit: user.unit || 'kg', targetWeight: user.targetWeight ?? null, effortScale: user.effortScale || 'rir', timerSound: user.timerSound || 'beep', timerPlaySound: user.timerPlaySound ?? 1, timerVibrate: user.timerVibrate ?? 1, timerFlash: user.timerFlash ?? 0, showMuscleBubbles: user.showMuscleBubbles ?? 1, memeMode: user.memeMode || 'off', theme: user.theme || 'dark', friendCode: friendCode ?? null, language: user.language || 'en', schedule: user.schedule ?? null, questionnaire: user.questionnaire ?? null, questionnaireUpdatedAt: user.questionnaireUpdatedAt ?? null }
      res.json({ user: safeUser, csrfToken })
    } catch (err) {
      next(err)
    }
  })

  // CSRF bootstrap: the token is returned in JSON and mirrored into an
  // HttpOnly cookie. Client sends it back via X-CSRF-Token on every write.
  app.get('/api/auth/csrf', (req, res) => {
    // Bootstrap must be idempotent: rotating the cookie on every page load (or
    // on every StrictMode double-effect) invalidates the token already held by
    // other tabs and causes spurious 403s on signup/login/write requests.
    const existing = getCookie(req, CSRF_COOKIE)
    if (!existing) {
      const csrfToken = createCsrfToken()
      res.setHeader('Set-Cookie', serializeCookie(CSRF_COOKIE, csrfToken, {
        maxAge: SESSION_MAX_AGE_SECS,
        httpOnly: true,
        secure: isSecureRequest(req),
        sameSite: cookieSameSite(),
      }))
      return res.json({ csrfToken })
    }
    res.json({ csrfToken: existing })
  })

  app.post('/api/auth/logout', requireAuth, async (req, res, next) => {
    try {
      await db.revokeUserTokens(authedUserId(req))
      clearSessionCookies(req, res)
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/auth/me', requireAuth, async (req, res, next) => {
    try {
      // Older accounts have no friend code yet; the invite card needs one.
      await db.ensureFriendCode(authedUserId(req))
      const user = await db.getUserById(authedUserId(req))
      if (!user) return res.status(404).json({ error: 'User not found' })
      res.json({ user })
    } catch (err) {
      next(err)
    }
  })

  app.put('/api/auth/profile', requireAuth, async (req, res, next) => {
    try {
      const userId = authedUserId(req)
      const body = bodyOf(req)
      const has = (key: string): boolean => Object.prototype.hasOwnProperty.call(body, key)
      const hasGender = has('gender')
      const hasEmail = has('email')
      const hasName = has('name')
      const hasBw = has('bodyweight')
      const hasBwUnit = has('bodyweightUnit')
      const hasUnit = has('unit')
      const hasEffort = has('effortScale')
      const hasTimerSound = has('timerSound')
      const hasTimerPlaySound = has('timerPlaySound')
      const hasTimerVibrate = has('timerVibrate')
      const hasTimerFlash = has('timerFlash')
      const hasShowMuscleBubbles = has('showMuscleBubbles')
      const hasMemeMode = has('memeMode')
      const hasTheme = has('theme')
      const hasLanguage = has('language')
      const hasSchedule = has('schedule')
      const hasPlan = has('plan')
      if (
        !hasGender && !hasEmail && !hasName && !hasBw && !hasBwUnit && !hasUnit &&
        !hasEffort && !hasTimerSound && !hasTimerPlaySound && !hasTimerVibrate &&
        !hasTimerFlash && !hasShowMuscleBubbles && !hasMemeMode && !hasTheme && !hasLanguage && !hasSchedule && !hasPlan
      ) {
        return res.status(400).json({ error: 'Nothing to update' })
      }
      const updates: UserProfileUpdates = {}
      if (hasName) {
        const cleanName = typeof body.name === 'string' ? body.name.trim().slice(0, 30) : ''
        if (cleanName.length < 2) {
          return res.status(400).json({ error: 'Please enter your name (2-30 characters)' })
        }
        updates.name = cleanName
      }
      if (hasEmail) {
        const cleanEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
        if (!isValidEmail(cleanEmail)) {
          return res.status(400).json({ error: 'Valid email is required' })
        }
        updates.email = cleanEmail
      }
      if (hasGender) {
        const raw = body.gender
        const gender = raw === null ? null : typeof raw === 'string' && raw.trim() === '' ? null : String(raw).trim().toLowerCase()
        if (gender !== null && !GENDERS.includes(gender)) {
          return res.status(400).json({ error: 'Gender must be male, female, other, or empty to clear' })
        }
        updates.gender = gender
      }
      if (hasBw) {
        const bw = body.bodyweight === null || body.bodyweight === '' ? null : Number(body.bodyweight)
        if (bw !== null && !isPositiveNumber(bw)) {
          return res.status(400).json({ error: 'bodyweight must be a positive number' })
        }
        updates.bodyweight = bw
      }
      if (hasBwUnit) {
        const bwUnit = String(body.bodyweightUnit || '').toLowerCase()
        if (bwUnit !== 'kg' && bwUnit !== 'lbs') {
          return res.status(400).json({ error: 'bodyweightUnit must be kg or lbs' })
        }
        updates.bodyweightUnit = bwUnit
      }
      if (hasUnit) {
        const unit = String(body.unit || '').toLowerCase()
        if (unit !== 'kg' && unit !== 'lbs') {
          return res.status(400).json({ error: 'unit must be kg or lbs' })
        }
        updates.unit = unit
      }
      if (hasEffort) {
        const scale = String(body.effortScale || '').toLowerCase()
        if (scale !== 'rir' && scale !== 'rpe' && scale !== 'off') {
          return res.status(400).json({ error: 'effortScale must be rir, rpe, or off' })
        }
        updates.effortScale = scale
      }
      if (hasTimerSound) {
        const sound = String(body.timerSound || '').toLowerCase()
        if (!['off', 'beep', 'chime', 'bell'].includes(sound)) {
          return res.status(400).json({ error: 'timerSound must be off, beep, chime, or bell' })
        }
        updates.timerSound = sound
      }
      if (hasTimerPlaySound) {
        updates.timerPlaySound = body.timerPlaySound ? 1 : 0
      }
      if (hasTimerVibrate) {
        updates.timerVibrate = body.timerVibrate ? 1 : 0
      }
      if (hasTimerFlash) {
        updates.timerFlash = body.timerFlash ? 1 : 0
      }
      if (hasShowMuscleBubbles) {
        updates.showMuscleBubbles = body.showMuscleBubbles ? 1 : 0
      }
      if (hasMemeMode) {
        const mode = String(body.memeMode ?? '').trim().toLowerCase()
        if (!oneOf(MEME_MODES, mode)) {
          return res.status(400).json({ error: 'memeMode must be off, cat, dog, or both' })
        }
        updates.memeMode = mode
      }
      if (hasTheme) {
        // Keep the account's theme aligned with the app so the monthly report
        // email uses the palette the user actually sees.
        const theme = String(body.theme || '').toLowerCase()
        if (!oneOf(THEME_IDS, theme)) {
          return res.status(400).json({ error: `theme must be one of: ${THEME_IDS.join(', ')}` })
        }
        updates.theme = theme
      }
      if (hasLanguage) {
        const lang = String(body.language || '').toLowerCase()
        if (lang !== 'en' && lang !== 'zh' && lang !== 'es') {
          return res.status(400).json({ error: 'language must be en, zh, or es' })
        }
        updates.language = lang
      }
      if (hasSchedule) {
        // Shape validation lives in normalizeSchedule (db.ts) — bad plans fail
        // loudly with a 400 so the editor can show what's wrong.
        updates.schedule = body.schedule
      }
      if (hasPlan) {
        // Questionnaire answers (goal / experience / days / equipment ...).
        const p = body.plan
        if (p === null) {
          updates.plan = null
        } else {
          if (typeof p !== 'object' || Array.isArray(p)) {
            return res.status(400).json({ error: 'plan must be an object' })
          }
          const plan = p as Record<string, unknown>
          const days = Number(plan.daysPerWeek)
          if (!Number.isInteger(days) || days < 1 || days > 7) {
            return res.status(400).json({ error: 'daysPerWeek must be an integer from 1 to 7' })
          }
          if (!plan.goal || !plan.experience || !plan.equipment) {
            return res.status(400).json({ error: 'goal, experience and equipment are required' })
          }
          if (typeof plan.goal !== 'string' || !GOALS.includes(plan.goal)) {
            return res.status(400).json({ error: `goal must be one of: ${GOALS.join(", ")}` })
          }
          if (typeof plan.experience !== 'string' || !EXPERIENCE.includes(plan.experience)) {
            return res.status(400).json({ error: `experience must be one of: ${EXPERIENCE.join(", ")}` })
          }
          const minutes = plan.sessionMinutes == null || plan.sessionMinutes === '' ? null : Number(plan.sessionMinutes)
          if (minutes !== null && !isPositiveNumber(minutes)) {
            return res.status(400).json({ error: 'sessionMinutes must be a positive number' })
          }
          updates.plan = {
            goal: String(plan.goal),
            experience: String(plan.experience),
            daysPerWeek: days,
            equipment: String(plan.equipment),
            sessionMinutes: minutes,
            generatePlan: !!plan.generatePlan,
          }
        }
      }
      const user = await db.updateUserProfile(userId, updates)
      if (!user) return res.status(404).json({ error: 'User not found' })
      res.json({ user })
    } catch (caught) {
      const err = routeError(caught)
      if (err.code === 'EMAIL_TAKEN') {
        return res.status(409).json({ error: 'Email already in use' })
      }
      // normalizeSchedule validation errors surface as 400s.
      if (String(err.message || '').startsWith('schedule')) {
        return res.status(400).json({ error: err.message })
      }
      next(caught)
    }
  })

  app.delete('/api/auth/me', requireAuth, async (req, res, next) => {
    try {
      const ok = await db.deleteUser(authedUserId(req))
      if (!ok) return res.status(404).json({ error: 'User not found' })
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  // Registration questionnaire (goals) — saved once at onboarding and
  // refillable from the account page. The client reads the answers back via
  // GET /api/auth/me (user.questionnaire).
  app.put('/api/auth/questionnaire', requireAuth, async (req, res, next) => {
    try {
      const userId = authedUserId(req)
      const rawAnswers = bodyOf(req).answers
      const answersRecord = rawAnswers && typeof rawAnswers === 'object' && !Array.isArray(rawAnswers)
        ? rawAnswers as Record<string, unknown>
        : {}
      const bodyweight = Number(answersRecord.bodyweight)
      if (!isValidBodyweightForProfile(bodyweight)) {
        return res.status(400).json({ error: 'bodyweight must be between 20 and 400' })
      }
      const bodyweightUnit = String(answersRecord.bodyweightUnit || 'kg').toLowerCase()
      if (!BODYWEIGHT_UNITS.includes(bodyweightUnit)) {
        return res.status(400).json({ error: 'bodyweightUnit must be kg or lbs' })
      }
      const answers = { ...answersRecord }
      delete answers.bodyweight
      delete answers.bodyweightUnit
      await db.updateUserProfile(userId, { bodyweight, bodyweightUnit })
      const user = await db.saveQuestionnaire(userId, answers)
      if (!user) return res.status(404).json({ error: 'User not found' })
      res.json({ user })
    } catch (caught) {
      const err = routeError(caught)
      if (String(err.message || '').includes('required')) {
        return res.status(400).json({ error: err.message })
      }
      next(caught)
    }
  })

  // --- Friends (email / QR-code invites) ---

  app.get('/api/friends', requireAuth, async (req, res, next) => {
    try {
      res.json(await db.listFriendships(authedUserId(req)))
    } catch (err) {
      next(err)
    }
  })

  // Public-in-app profile lookup. Accepts a QR friend code or an email so the
  // client can show a profile card before sending a request. Only public
  // fields are returned; the requester cannot look itself up.
  app.get('/api/friends/lookup', requireAuth, async (req, res, next) => {
    try {
      const userId = authedUserId(req)
      const code = typeof req.query.code === 'string' ? req.query.code.trim() : ''
      const email = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : ''
      if (!code && !email) return res.status(400).json({ error: 'A friend code or email is required' })
      if (email && !isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required' })
      const user = code ? await db.getUserByFriendCode(code) : await db.getUserByEmail(email)
      const notFound = !user || user.id === userId
      return notFound
        ? res.status(404).json({ error: 'User not found', code: 'FRIEND_NOT_FOUND' })
        : res.json({ user: { id: user.id, name: user.name || user.email, friendCode: user.friendCode, gender: normalizeGender(user.gender) ?? null } })
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/friends/requests', requireAuth, async (req, res, next) => {
    try {
      const userId = authedUserId(req)
      const body = bodyOf(req)
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const code = typeof body.code === 'string' ? body.code.trim() : ''
      if (!email && !code) return res.status(400).json({ error: 'An email or friend code is required' })
      if (email && !isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required' })
      const target = email ? await db.getUserByEmail(email) : await db.getUserByFriendCode(code)
      if (target) {
        const list = await db.createFriendRequest(userId, target.id)
        // Wake the addressee's header badge instead of waiting for a refetch.
        broadcastRoom(env, `pk-user:${target.id}`, { type: 'friend-request' })
        res.status(201).json(list)
      } else {
        res.status(404).json({ error: 'No user found for that email or code', code: 'FRIEND_NOT_FOUND' })
      }
    } catch (caught) {
      const err = routeError(caught)
      if (err.code && FRIEND_ERROR_STATUS[err.code]) {
        return res.status(FRIEND_ERROR_STATUS[err.code]).json({ error: err.message, code: err.code })
      }
      next(caught)
    }
  })

  app.post('/api/friends/requests/:id/accept', requireAuth, async (req, res, next) => {
    try {
      const userId = authedUserId(req)
      const pending = await env.DB
        .prepare("SELECT requester_id FROM friendships WHERE id = ? AND status = 'pending'")
        .bind(req.params.id)
        .first<{ requester_id: string }>()
      const result = await db.respondFriendRequest(userId, req.params.id, true)
      if (!result) return res.status(404).json({ error: 'Friend request not found' })
      // The requester's sent list and header badge settle without a reload.
      if (pending?.requester_id && pending.requester_id !== userId) {
        broadcastRoom(env, `pk-user:${pending.requester_id}`, { type: 'friend-accepted' })
      }
      res.json(result)
    } catch (err) {
      next(err)
    }
  })

  // Decline (recipient) and cancel (requester) share the route: both just
  // remove a pending row, and db enforces which side may do it.
  app.delete('/api/friends/requests/:id', requireAuth, async (req, res, next) => {
    try {
      const userId = authedUserId(req)
      const pending = await env.DB
        .prepare('SELECT requester_id FROM friendships WHERE id = ?')
        .bind(req.params.id)
        .first<{ requester_id: string }>()
      if (!pending) return res.status(404).json({ error: 'Friend request not found' })
      const result = pending.requester_id === userId
        ? await db.cancelFriendRequest(userId, req.params.id)
        : await db.respondFriendRequest(userId, req.params.id, false)
      if (result) {
        res.json(result)
      } else {
        res.status(404).json({ error: 'Friend request not found' })
      }
    } catch (err) {
      next(err)
    }
  })

  app.delete('/api/friends/:id', requireAuth, async (req, res, next) => {
    try {
      const result = await db.removeFriend(authedUserId(req), req.params.id)
      if (!result) return res.status(404).json({ error: 'Friend not found' })
      res.json(result)
    } catch (err) {
      next(err)
    }
  })

  // --- Exercises (public) ---

  app.get('/api/exercises', optionalAuth, async (req, res, next) => {
    try {
      const userId = optionalUserId(req)
      const publicOnly = req.query.public === '1' || !userId
      const customOnly = req.query.custom === '1' || req.query.custom === 'true'
      const effectiveUserId = publicOnly ? null : userId
      // Public rows never vary by user: let the browser and Cloudflare edge
      // cache them for a minute (and serve stale while revalidating). Any
      // response that can include private custom rows stays no-store.
      if (publicOnly && !customOnly) {
        res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
      }
      // No `limit` → legacy full array (search, sidebar, Programs, PK).
      // `limit` present → paginated object for the infinite-scroll lists.
      if (req.query.limit === undefined) {
        return res.json(await db.getExercises(effectiveUserId, { publicOnly, customOnly }))
      }
      const queryLang = typeof req.query.lang === 'string' ? req.query.lang : ''
      const lang = queryLang === 'en' || queryLang === 'zh' || queryLang === 'es' ? queryLang : 'en'
      const querySort = typeof req.query.sort === 'string' ? req.query.sort : ''
      const sort = querySort === 'alpha' || querySort === 'difficulty' ? querySort : 'default'
      res.json(await db.listExercisesPage(effectiveUserId, {
        limit: req.query.limit,
        offset: req.query.offset,
        target: req.query.target,
        category: req.query.category,
        equipment: req.query.equipment,
        custom: req.query.custom === '1' || req.query.custom === 'true',
        difficulty: req.query.difficulty,
        sort,
        lang,
      }))
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/exercises', requireAuth, async (req, res, next) => {
    try {
      const body = bodyOf(req)
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      const category = typeof body.category === 'string' ? body.category.trim() : ''
      const target = typeof body.target === 'string' ? body.target.trim() : ''
      const equipment = typeof body.equipment === 'string' ? body.equipment.trim() : ''
      const gifUrl = typeof body.gifUrl === 'string' ? body.gifUrl.trim() : ''
      const instructions = typeof body.instructions === 'string' ? body.instructions.trim() : ''
      const instructionsLang = body.instructionsLang === 'zh' || body.instructionsLang === 'es' ? body.instructionsLang : 'en'
      const instructionSteps = Array.isArray(body.instructionSteps)
        ? body.instructionSteps as unknown[]
        : []
      if (!name || !category || !target) {
        return res.status(400).json({ error: 'name, category, and target are required' })
      }
      if (gifUrl && !/^https?:\/\/\S+$/i.test(gifUrl)) {
        return res.status(400).json({ error: 'gifUrl must be an http(s) URL' })
      }
      if (gifUrl.length > 1000) {
        return res.status(400).json({ error: 'gifUrl is too long' })
      }
      if (instructions.length > 4000) {
        return res.status(400).json({ error: 'instructions are too long (max 4000 characters)' })
      }
      if (instructionSteps.length > 20) {
        return res.status(400).json({ error: 'instructionSteps must contain at most 20 entries' })
      }
      const cleanSteps: string[] = []
      for (const step of instructionSteps) {
        if (typeof step !== 'string') {
          return res.status(400).json({ error: 'each instruction step must be a string' })
        }
        const trimmed = step.trim()
        if (trimmed.length > 500) {
          return res.status(400).json({ error: 'each instruction step is too long (max 500 characters)' })
        }
        if (trimmed) cleanSteps.push(trimmed)
      }
      res.status(201).json(await db.createExercise(authedUserId(req), { name, category, target, equipment, gifUrl: gifUrl || null, instructionSteps: cleanSteps, instructions, instructionsLang }))
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/exercises/:id', optionalAuth, async (req, res, next) => {
    try {
      const ex = await db.getExercise(req.params.id, optionalUserId(req))
      if (!ex) return res.status(404).json({ error: 'Exercise not found' })
      res.json(ex)
    } catch (err) {
      next(err)
    }
  })

  app.put('/api/exercises/:id', requireAuth, async (req, res, next) => {
    try {
      const body = bodyOf(req)
      const fields: UpdateExerciseInput = {}
      if ('name' in body) {
        fields.name = typeof body.name === 'string' ? body.name.trim() : ''
        if (!fields.name) return res.status(400).json({ error: 'name is required' })
      }
      if ('instructions' in body) {
        fields.instructions = typeof body.instructions === 'string' ? body.instructions : ''
      }
      if ('instructionsLang' in body) {
        fields.instructionsLang = body.instructionsLang === 'zh' || body.instructionsLang === 'es' ? body.instructionsLang : 'en'
      }
      if (Object.keys(fields).length === 0) {
        return res.status(400).json({ error: 'Nothing to update' })
      }
      const ex = await db.updateExercise(authedUserId(req), req.params.id, fields)
      if (!ex) return res.status(404).json({ error: 'Exercise not found' })
      res.json(ex)
    } catch (err) {
      next(err)
    }
  })

  app.delete('/api/exercises/:id', requireAuth, async (req, res, next) => {
    try {
      const ok = await db.deleteExercise(authedUserId(req), req.params.id)
      if (!ok) return res.status(404).json({ error: 'Exercise not found' })
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  // --- Exercise media (uploaded custom-exercise GIFs) ---
  // GIF bytes are stored base64 in PostgreSQL (exercise_media) and served back
  // through the public GET /api/media/:id so <img> tags can load them without
  // auth headers. Ids are unguessable UUIDs — same trust model as pasted URLs.

  // Base64 inflation is about 4/3; uploads are capped at 1.4 MB so each stored
  // row stays small.
  const MAX_GIF_BYTES = 1400000

  app.post(
    '/api/media',
    requireAuth,
    // Fail before the body is read: a rejected Host must not answer a body
    // error (400) or store a row whose URL can never be built.
    (req, res, next) => {
      // Resolved once here so the stored URL uses the same origin it validated.
      const origin = configuredApiOrigin()
      res.locals.mediaOrigin = origin
      if (hasMediaUrlOrigin(req, origin)) return next()
      next(new Error('PUBLIC_API_ORIGIN must be configured to serve uploaded media URLs'))
    },
    express.raw({ type: 'image/*', limit: '4mb' }),
    async (req, res, next) => {
      try {
        const rawBody: unknown = req.body
        const buf = toBytes(rawBody)
        if (!buf || buf.length === 0) {
          return res.status(400).json({ error: 'GIF file body is required (Content-Type image/gif)' })
        }
        if (buf.length > MAX_GIF_BYTES) {
          return res.status(413).json({ error: 'GIF is too large (max 1.4 MB)' })
        }
        // Magic bytes gate: renamed non-GIF uploads are rejected.
        const magic = String.fromCharCode(...buf.subarray(0, 6))
        if (magic !== 'GIF87a' && magic !== 'GIF89a') {
          return res.status(400).json({ error: 'Only GIF files are supported' })
        }
        const media = storedRow(await db.createMedia(authedUserId(req), 'image/gif', buf.toString('base64')))
        // Absolute http(s) URL keeps exercises.gif_url validation/display untouched.
        const origin = (res.locals.mediaOrigin ?? null) as URL | null
        res.status(201).json({ id: media.id, url: buildMediaUrl(req, media.id, origin) })
      } catch (err) {
        next(err)
      }
    },
  )

  app.get('/api/media/:id', async (req, res, next) => {
    try {
      const media = await db.getMedia(req.params.id)
      if (!media) return res.status(404).json({ error: 'Media not found' })
      const buf: EncodedBytes = Buffer.from(media.data, 'base64')
      res.setHeader('Content-Type', media.content_type || 'image/gif')
      res.setHeader('Content-Length', String(buf.length))
      res.setHeader('Cache-Control', 'public, max-age=86400')
      res.send(buf)
    } catch (err) {
      next(err)
    }
  })

  // --- GIF cover (first frame → PNG) ---
  // Only allowlisted hosts with public addresses are fetched; redirects are
  // revalidated hop by hop. Best-effort per-IP limiter (per isolate) keeps the
  // anonymous decode endpoint from being used as a free image proxy.

  const MAX_GIF_FETCH_BYTES = 4 * 1024 * 1024
  const coverRequests = new Map<string, number[]>()
  const COVER_LIMIT = 30
  const COVER_WINDOW_MS = 60_000

  app.get('/api/gif-cover', async (req, res, next) => {
    try {
      const now = Date.now()
      const ip = String(req.get('cf-connecting-ip') ?? req.ip)
      const recent = (coverRequests.get(ip) ?? []).filter((at) => now - at < COVER_WINDOW_MS)
      if (recent.length >= COVER_LIMIT) {
        return res.status(429).json({ error: 'Too many cover requests' })
      }
      recent.push(now)
      coverRequests.set(ip, recent)
      if (coverRequests.size > 1000) {
        coverRequests.delete(coverRequests.keys().next().value as string)
      }

      const rawUrl = String(req.query.url ?? '').trim()
      if (!rawUrl || rawUrl.length > 1000) {
        return res.status(400).json({ error: 'url must be an http(s) URL under 1000 characters' })
      }
      let url: URL
      try {
        url = validateFetchUrl(rawUrl)
      } catch {
        return res.status(400).json({ error: 'url host is not allowed' })
      }

      // Cache API: one decode per unique URL, then pure cache hits.
      const cacheKey = new Request(`https://gif-cover.internal/${encodeURIComponent(url.toString())}`)
      const cache = typeof caches !== 'undefined'
        ? (caches as unknown as { default?: EdgeCache }).default ?? null
        : null
      if (cache) {
        const hit = await cache.match(cacheKey)
        if (hit) {
          const buf: EncodedBytes = Buffer.from(await hit.arrayBuffer())
          res.setHeader('Content-Type', 'image/png')
          res.setHeader('Cache-Control', 'public, max-age=86400')
          res.setHeader('Content-Length', String(buf.length))
          return res.send(buf)
        }
      }

      const upstream = await fetchSafe(url.toString())
      if (!upstream.ok) {
        return res.status(502).json({ error: `upstream ${upstream.status}` })
      }

      const buf = await upstream.arrayBuffer()
      if (buf.byteLength > MAX_GIF_FETCH_BYTES) {
        return res.status(413).json({ error: 'gif is too large' })
      }
      const sig = String.fromCharCode(...new Uint8Array(buf.slice(0, 6)))
      if (sig !== 'GIF87a' && sig !== 'GIF89a') {
        return res.status(415).json({ error: 'not a gif' })
      }

      // Image.decode reads a still image: GIFs/animated WebPs resolve to their
      // first frame, so a cover never walks every frame.
      const frame = await Image.decode(new Uint8Array(buf))
      // A fresh view guarantees an ArrayBuffer-backed body for Response.
      const png = new Uint8Array(await frame.encode())

      if (cache) {
        await cache.put(cacheKey, new Response(png, {
          headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' },
        }))
      }
      res.setHeader('Content-Type', 'image/png')
      res.setHeader('Cache-Control', 'public, max-age=86400')
      res.setHeader('Content-Length', String(png.byteLength))
      res.send(Buffer.from(png))
    } catch (caught) {
      // Failed SSRF checks are client errors, never internal details.
      if (/not allowed|dns|redirect|protocol|credentials/i.test(String(routeError(caught).message))) {
        return res.status(400).json({ error: 'url is not allowed' })
      }
      next(caught)
    }
  })

  // --- Workout lists (protected) ---

  app.get('/api/workoutlists', requireAuth, async (req, res, next) => {
    try {
      res.json(await db.listWorkoutLists(authedUserId(req)))
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/workoutlists', requireAuth, async (req, res, next) => {
    try {
      const userId = authedUserId(req)
      const body = bodyOf(req)
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      if (!name) return res.status(400).json({ error: 'name is required' })
      const exerciseId = typeof body.exerciseId === 'string' ? body.exerciseId : null
      // Preset/plan creation sends the whole exercise sequence (with
      // prescribed sets/reps + rest settings) in one call.
      let exercises: ListSeedEntry[] | null = null
      if (Array.isArray(body.exercises)) {
        const entries: unknown[] = body.exercises
        if (entries.length > 30) {
          return res.status(400).json({ error: 'exercises must contain at most 30 entries' })
        }
        exercises = entries
          .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
          .filter((entry) => typeof entry.exerciseId === 'string' && Boolean(entry.exerciseId))
          .map((entry) => ({
            exerciseId: entry.exerciseId,
            restSecs: optionalNumber(entry.restSecs),
            prescribedSets: optionalNumber(entry.prescribedSets),
            prescribedReps: optionalString(entry.prescribedReps),
          }))
      }
      res.status(201).json(await db.createWorkoutList(userId, name, exerciseId, exercises))
    } catch (caught) {
      const err = routeError(caught)
      if (err.code === 'WORKOUT_NAME_CONFLICT') {
        return res.status(409).json({
          error: err.message || 'A workout with this name already exists',
          existing: err.existing || undefined,
        })
      }
      next(caught)
    }
  })

  app.put('/api/workoutlists/:id', requireAuth, async (req, res, next) => {
    try {
      const rename = bodyOf(req).name
      const name = typeof rename === 'string' ? rename.trim() : ''
      if (!name) return res.status(400).json({ error: 'name is required' })
      const list = await db.renameWorkoutList(authedUserId(req), req.params.id, name)
      if (!list) return res.status(404).json({ error: 'Workout list not found' })
      res.json(list)
    } catch (caught) {
      const err = routeError(caught)
      if (err.code === 'WORKOUT_NAME_CONFLICT') {
        return res.status(409).json({
          error: err.message || 'A workout with this name already exists',
          existing: err.existing || undefined,
        })
      }
      next(caught)
    }
  })

  app.delete('/api/workoutlists/:id', requireAuth, async (req, res, next) => {
    try {
      const ok = await db.deleteWorkoutList(authedUserId(req), req.params.id)
      if (!ok) return res.status(404).json({ error: 'Workout list not found' })
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/workoutlists/:id/exercises', requireAuth, async (req, res, next) => {
    try {
      const body = bodyOf(req)
      const exerciseId = typeof body.exerciseId === 'string' ? body.exerciseId : ''
      if (!exerciseId) return res.status(400).json({ error: 'exerciseId is required' })
      // Optional preset prescription carried with a single-exercise add.
      const prescription: Prescription = {}
      if ('restSecs' in body) prescription.restSecs = optionalNumber(body.restSecs)
      if ('prescribedSets' in body) prescription.prescribedSets = optionalNumber(body.prescribedSets)
      if ('prescribedReps' in body) prescription.prescribedReps = optionalString(body.prescribedReps)
      const list = await db.addExerciseToList(
        authedUserId(req),
        req.params.id,
        exerciseId,
        Object.keys(prescription).length > 0 ? prescription : null,
      )
      if (!list) return res.status(404).json({ error: 'Workout list or exercise not found' })
      res.json(list)
    } catch (err) {
      next(err)
    }
  })

  app.delete('/api/workoutlists/:id/exercises/:exerciseId', requireAuth, async (req, res, next) => {
    try {
      const list = await db.removeExerciseFromList(authedUserId(req), req.params.id, req.params.exerciseId)
      if (!list) return res.status(404).json({ error: 'Workout list not found' })
      res.json(list)
    } catch (err) {
      next(err)
    }
  })

  // Manual ordering (drag-to-reorder). Registered before the ":exerciseId"
  // route so the literal "reorder" segment is not swallowed as an id.
  // The payload must list every exercise in the target list exactly once —
  // see db.reorderListExercises.
  app.put('/api/workoutlists/:id/exercises/reorder', requireAuth, async (req, res, next) => {
    try {
      const rawOrder = bodyOf(req).order
      const order: unknown[] | null = Array.isArray(rawOrder) ? rawOrder as unknown[] : null
      if (!order || order.length === 0) {
        return res.status(400).json({ error: 'order must be a non-empty array of exercise ids' })
      }
      if (order.some((id) => typeof id !== 'string' || !id)) {
        return res.status(400).json({ error: 'order must contain exercise ids' })
      }
      const list = await db.reorderListExercises(authedUserId(req), req.params.id, order)
      if (!list) {
        return res.status(400).json({ error: 'order must match the workouts exercises exactly' })
      }
      res.json(list)
    } catch (err) {
      next(err)
    }
  })

  app.put('/api/workoutlists/:id/exercises/:exerciseId', requireAuth, async (req, res, next) => {
    try {
      const body = bodyOf(req)
      const settings: ExerciseSettingsInput = {}
      if ('restSecs' in body) settings.restSecs = body.restSecs
      if ('restEnabled' in body) settings.restEnabled = body.restEnabled
      if ('rirEnabled' in body) settings.rirEnabled = body.rirEnabled
      if ('prescribedSets' in body) settings.prescribedSets = body.prescribedSets
      if ('prescribedReps' in body) settings.prescribedReps = body.prescribedReps
      if (Object.keys(settings).length === 0) {
        return res.status(400).json({ error: 'Nothing to update' })
      }
      const list = await db.updateExerciseSettings(authedUserId(req), req.params.id, req.params.exerciseId, settings)
      if (!list) return res.status(404).json({ error: 'Workout list or exercise not found' })
      res.json(list)
    } catch (caught) {
      const err = routeError(caught)
      if (String(err.message || '').includes('restSecs') || String(err.message || '').includes('RIR logging does not apply')) {
        return res.status(400).json({ error: err.message })
      }
      next(caught)
    }
  })

  // --- Workout Sessions (protected) ---

  app.post('/api/workoutlists/:id/sessions', requireAuth, async (req, res, next) => {
    try {
      const session = await db.createSession(authedUserId(req), req.params.id)
      if (!session) return res.status(404).json({ error: 'Workout list not found' })
      res.status(201).json(session)
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/workoutlists/:id/sessions', requireAuth, async (req, res, next) => {
    try {
      const sessions = await db.listSessionsForList(authedUserId(req), req.params.id)
      if (sessions === null) return res.status(404).json({ error: 'Workout list not found' })
      res.json(sessions)
    } catch (err) {
      next(err)
    }
  })

  // All sessions across live and deleted workout lists — feeds the journal.
  app.get('/api/sessions', requireAuth, async (req, res, next) => {
    try {
      res.json(await db.listAllSessionsForUser(authedUserId(req)))
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/sessions/:sessionId', requireAuth, async (req, res, next) => {
    try {
      const session = await db.getOwnedSession(authedUserId(req), req.params.sessionId)
      if (!session) return res.status(404).json({ error: 'Session not found' })
      res.json(session)
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/sessions/:sessionId/sets', requireAuth, async (req, res, next) => {
    try {
      const body = bodyOf(req)
      const exerciseId = body.exerciseId
      if (typeof exerciseId !== 'string' || !exerciseId) {
        return res.status(400).json({ error: 'exerciseId is required' })
      }
      const setNumberRaw = body.setNumber
      if (setNumberRaw == null) return res.status(400).json({ error: 'setNumber is required' })
      const setNumber = Number(setNumberRaw)
      if (!Number.isFinite(setNumber)) return res.status(400).json({ error: 'setNumber is required' })
      const scale = body.effort_scale ?? body.effortScale
      const session = await db.logSet(
        authedUserId(req),
        req.params.sessionId,
        exerciseId,
        setNumber,
        optionalNumber(body.reps),
        optionalNumber(body.weight),
        optionalString(body.weightUnit),
        body.rir,
        scale,
      )
      if (!session) return res.status(404).json({ error: 'Session not found or already completed' })
      res.json(session)
    } catch (caught) {
      const err = routeError(caught)
      if (String(err.message || '').includes('rir')) {
        return res.status(400).json({ error: err.message })
      }
      next(caught)
    }
  })

  app.delete('/api/sessions/:sessionId/sets/:setId', requireAuth, async (req, res, next) => {
    try {
      const session = await db.deleteSet(authedUserId(req), req.params.sessionId, req.params.setId)
      if (!session) return res.status(404).json({ error: 'Session not found or already completed' })
      res.json(session)
    } catch (err) {
      next(err)
    }
  })

  app.put('/api/sessions/:sessionId/sets/:setId', requireAuth, async (req, res, next) => {
    try {
      const body = bodyOf(req)
      const scale = body.effort_scale ?? body.effortScale
      const session = await db.updateSet(
        authedUserId(req),
        req.params.sessionId,
        req.params.setId,
        optionalNumber(body.reps),
        optionalNumber(body.weight),
        optionalString(body.weightUnit),
        body.rir,
        scale,
      )
      if (!session) return res.status(404).json({ error: 'Session not found or already completed' })
      res.json(session)
    } catch (caught) {
      const err = routeError(caught)
      if (String(err.message || '').includes('rir')) {
        return res.status(400).json({ error: err.message })
      }
      next(caught)
    }
  })

  app.put('/api/sessions/:sessionId/complete', requireAuth, async (req, res, next) => {
    try {
      const session = await db.completeSession(authedUserId(req), req.params.sessionId)
      if (!session) return res.status(404).json({ error: 'Session not found' })
      res.json(session)
    } catch (caught) {
      const err = routeError(caught)
      if (err.code === 'INCOMPLETE_SETS' || err.code === 'EMPTY_SESSION') {
        return res.status(400).json({
          error: err.message,
          code: err.code,
          incompleteCount: err.incompleteCount ?? 0,
          incompleteIds: err.incompleteIds || [],
        })
      }
      next(caught)
    }
  })

  app.put('/api/sessions/:sessionId/bodyweight', requireAuth, async (req, res, next) => {
    try {
      const body = bodyOf(req)
      const session = await db.updateSessionBodyweight(
        authedUserId(req),
        req.params.sessionId,
        body.bodyweight ?? null,
        body.bodyweightUnit || 'kg',
      )
      if (!session) return res.status(404).json({ error: 'Session not found' })
      res.json(session)
    } catch (caught) {
      const err = routeError(caught)
      if (String(err.message || '').includes('bodyweight')) {
        return res.status(400).json({ error: err.message })
      }
      next(caught)
    }
  })

  // --- Weigh-in history (journal bodyweight card) ---

  app.get('/api/bodyweight', requireAuth, async (req, res, next) => {
    try {
      res.json(await db.listWeighIns(authedUserId(req)))
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/bodyweight', requireAuth, async (req, res, next) => {
    try {
      const body = bodyOf(req)
      const weight = body.weight
      if (weight === undefined || weight === null || weight === '') {
        return res.status(400).json({ error: 'weight is required' })
      }
      const loggedAt = typeof body.loggedAt === 'string' ? body.loggedAt : null
      res.status(201).json(await db.logWeighIn(authedUserId(req), weight, body.unit || 'kg', loggedAt))
    } catch (caught) {
      const err = routeError(caught)
      const message = String(err.message || '')
      if (message.includes('weight') || message.includes('logged_at')) {
        return res.status(400).json({ error: err.message })
      }
      next(caught)
    }
  })

  app.delete('/api/bodyweight/:id', requireAuth, async (req, res, next) => {
    try {
      const result = await db.deleteWeighIn(authedUserId(req), req.params.id)
      if (!result) return res.status(404).json({ error: 'Weigh-in not found' })
      res.json(result)
    } catch (err) {
      next(err)
    }
  })

  app.put('/api/bodyweight/goal', requireAuth, async (req, res, next) => {
    try {
      const targetWeight = bodyOf(req).targetWeight
      const value = targetWeight === null || targetWeight === '' ? null : Number(targetWeight)
      const user = await db.setTargetWeight(authedUserId(req), value)
      res.json({ user })
    } catch (caught) {
      const err = routeError(caught)
      if (String(err.message || '').includes('target weight')) {
        return res.status(400).json({ error: err.message })
      }
      next(caught)
    }
  })

  app.delete('/api/sessions/:sessionId', requireAuth, async (req, res, next) => {
    try {
      const ok = await db.deleteSession(authedUserId(req), req.params.sessionId)
      if (!ok) return res.status(404).json({ error: 'Session not found' })
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  app.delete('/api/workoutlists/:id/sessions', requireAuth, async (req, res, next) => {
    try {
      const result = await db.deleteSessionsForList(authedUserId(req), req.params.id)
      if (result === null) return res.status(404).json({ error: 'Workout list not found' })
      res.json({ ok: true, ...result })
    } catch (err) {
      next(err)
    }
  })

  // --- PK matches (accepted friends only) ---

  app.post('/api/pk/matches', requireAuth, async (req, res, next) => {
    try {
      const userId = authedUserId(req)
      const friendIdRaw = bodyOf(req).friendId
      const friendId = typeof friendIdRaw === 'string' ? friendIdRaw : ''
      if (!friendId) return res.status(400).json({ error: 'friendId is required' })
      const match = storedRow(await db.createPkMatch(userId, friendId))
      broadcastPkChange(match.id, userId)
      // The invited friend is not in the match room yet: their user room carries
      // the invitation to the Friends list and the header badge.
      broadcastRoom(env, `pk-user:${friendId}`, { type: 'pk-invited', matchId: match.id })
      res.status(201).json({ match })
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  app.get('/api/pk/matches', requireAuth, async (req, res, next) => {
    try {
      res.json({ matches: await db.listPkMatches(authedUserId(req)) })
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  app.get('/api/pk/matches/:id', requireAuth, async (req, res, next) => {
    try {
      const match = await db.getPkMatch(authedUserId(req), req.params.id)
      if (!match) return res.status(404).json({ error: 'PK match not found' })
      res.json({ match })
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  // History cleanup for a finished match. Both participants' lists drop the
  // row so neither keeps a result the other no longer sees.
  app.delete('/api/pk/matches/:id', requireAuth, async (req, res, next) => {
    try {
      const userId = authedUserId(req)
      const result = await db.deletePkMatchForUser(userId, req.params.id)
      if (!result) return res.status(404).json({ error: 'PK match not found' })
      for (const id of [userId, ...result.otherIds]) {
        broadcastRoom(env, `pk-user:${id}`, { type: 'pk-removed', matchId: req.params.id })
      }
      res.json({ ok: true })
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  app.post('/api/pk/matches/:id/respond', requireAuth, async (req, res, next) => {
    try {
      const body = bodyOf(req)
      if (typeof body.accept !== 'boolean') {
        return res.status(400).json({ error: 'accept must be a boolean' })
      }
      const userId = authedUserId(req)
      const matchId = req.params.id
      const { match, deleted, otherId } = await db.respondPkMatch(userId, matchId, body.accept)
      if (deleted) {
        // The row is gone, so watchers on the invitation page are told it ended
        // and the creator's list is nudged to refetch it away.
        const actor = await db.getUserById(userId)
        const byName = actor?.name || actor?.email || ''
        broadcastRoom(env, `pk:${matchId}`, { type: 'pk-declined', matchId, by: userId, byName })
        broadcastRoom(env, `pk-user:${otherId}`, { type: 'pk-declined', matchId, by: userId, byName })
        return res.json({ match: null })
      }
      const changed = storedRow(match)
      broadcastPkChange(changed.id, userId)
      res.json({ match: changed })
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  app.post('/api/pk/matches/:id/cancel', requireAuth, async (req, res, next) => {
    try {
      const userId = authedUserId(req)
      const matchId = req.params.id
      const { match, deleted, otherId } = await db.cancelPkMatch(userId, matchId)
      if (deleted) {
        // Notify an opponent who already has the invite open, and drop the
        // stale entry from their Friends -> PK matches list.
        const actor = await db.getUserById(userId)
        const byName = actor?.name || actor?.email || ''
        broadcastRoom(env, `pk:${matchId}`, { type: 'pk-cancelled', matchId, by: userId, byName })
        broadcastRoom(env, `pk-user:${otherId}`, { type: 'pk-cancelled', matchId, by: userId, byName })
        return res.json({ match: null })
      }
      const changed = storedRow(match)
      broadcastPkChange(changed.id, userId)
      res.json({ match: changed })
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  app.post('/api/pk/matches/:id/exercises', requireAuth, async (req, res, next) => {
    try {
      const userId = authedUserId(req)
      const exerciseId = typeof bodyOf(req).exerciseId === 'string' ? String(bodyOf(req).exerciseId) : ''
      if (!exerciseId) return res.status(400).json({ error: 'exerciseId is required' })
      const match = storedRow(await db.proposePkExercise(userId, req.params.id, exerciseId))
      broadcastPkChange(match.id, userId)
      res.json({ match })
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  app.post('/api/pk/matches/:id/exercises/:proposalId/respond', requireAuth, async (req, res, next) => {
    try {
      const body = bodyOf(req)
      if (typeof body.approve !== 'boolean') {
        return res.status(400).json({ error: 'approve must be a boolean' })
      }
      const userId = authedUserId(req)
      const match = storedRow(
        await db.respondPkExercise(userId, req.params.id, req.params.proposalId, body.approve),
      )
      broadcastPkChange(match.id, userId)
      res.json({ match })
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  app.post('/api/pk/matches/:id/ready', requireAuth, async (req, res, next) => {
    try {
      const userId = authedUserId(req)
      const result = await db.readyPkMatch(userId, req.params.id)
      broadcastPkChange(result.match.id, userId)
      res.json(result)
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  app.post('/api/pk/matches/:id/finish', requireAuth, async (req, res, next) => {
    try {
      const sessionId = typeof bodyOf(req).sessionId === 'string' ? String(bodyOf(req).sessionId) : ''
      if (!sessionId) return res.status(400).json({ error: 'sessionId is required' })
      const userId = authedUserId(req)
      const match = storedRow(await db.finishPkMatch(userId, req.params.id, sessionId))
      broadcastPkChange(match.id, userId)
      res.json({ match })
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  // --- Throw effects ---

  app.post('/api/throws', requireAuth, async (req, res, next) => {
    try {
      const body = bodyOf(req)
      const throwItem = await db.createThrow(authedUserId(req), {
        toUserId: typeof body.toUserId === 'string' ? body.toUserId : undefined,
        type: typeof body.type === 'string' ? body.type : undefined,
        count: typeof body.count === 'number' || typeof body.count === 'string' ? body.count : undefined,
        source: typeof body.source === 'string' ? body.source : null,
        matchId: typeof body.matchId === 'string' ? body.matchId : null,
      })
      const message = { type: 'throw', throw: throwItem }
      broadcastRoom(env, `throw:${throwItem.toUserId}`, message)
      broadcastRoom(env, `throw:${throwItem.fromUserId}`, message)
      res.status(201).json({ throw: throwItem })
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  app.get('/api/throws/inbox', requireAuth, async (req, res, next) => {
    try {
      res.json({ throws: await db.listThrowInbox(authedUserId(req)) })
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  // --- Points shop ---

  app.get('/api/points', requireAuth, async (req, res, next) => {
    try {
      res.json(await db.getPointsState(authedUserId(req)))
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/points/redeem', requireAuth, async (req, res, next) => {
    try {
      const state = await db.redeemShopItem(authedUserId(req), bodyOf(req).type)
      res.status(201).json(state)
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  app.post('/api/throws/:id/played', requireAuth, async (req, res, next) => {
    try {
      const ok = await db.markThrowPlayed(authedUserId(req), req.params.id)
      if (!ok) return res.status(404).json({ error: 'Throw not found' })
      res.json({ ok: true })
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  // --- Realtime ticket (websocket upgrade is handled in worker.ts) ---

  app.get('/api/realtime/ticket', requireAuth, async (req, res, next) => {
    try {
      const room = typeof req.query.room === 'string' ? req.query.room.trim() : ''
      const ticket = await db.createRealtimeTicket(authedUserId(req), room)
      res.json(ticket)
    } catch (caught) {
      if (sendFeatureError(res, caught)) return
      next(caught)
    }
  })

  // The frontend is a separate Cloudflare Worker (Next.js via vinext). This
  // Worker serves API routes only, so opening the API origin directly gets a
  // clean 404 instead of a second copy of the app.
  app.use((req, res) => {
    res.status(404).json({ error: 'Not found', path: req.path })
  })

  app.use((err: unknown, _req: ExpressRequest, res: ExpressResponse, _next: NextFunction) => {
    // Express only treats this as an error handler with all four parameters.
    void _next
    console.error(err)
    res.status(500).json({ error: 'Internal server error' })
  })

  return app
}
