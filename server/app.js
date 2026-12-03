import { env } from 'cloudflare:workers'
import express from 'express'
import { Image } from 'imagescript'
import db, { normalizeQuestionnaire } from './db.js'
import { hashPassword, verifyPassword, createToken, createCsrfToken } from './auth.js'
import { requireAuth, optionalAuth, requireCsrf } from './authMiddleware.js'
import { SESSION_COOKIE, CSRF_COOKIE, getCookie, serializeCookie, clearCookie, isSecureRequest, cookieSameSite } from './cookies.js'
import { broadcastRoom } from './realtime.js'
import { fetchSafe, validateFetchUrl, configuredApiOrigin } from './ssrf.js'
import { MEME_MODES, normalizeGender, THEME_IDS } from '../shared/normalize.js'
import { GENDERS, isPositiveNumber, isValidEmail } from './validate.js'

const GOALS = ['strength', 'muscle', 'fat_loss', 'general'] // 按你的问卷选项改
const EXPERIENCE = ['beginner', 'intermediate', 'advanced']
const BODYWEIGHT_UNITS = ['kg', 'lbs']
const SESSION_MAX_AGE_SECS = 7 * 24 * 60 * 60
const FRIEND_ERROR_STATUS = { FRIEND_SELF: 400, FRIEND_NOT_FOUND: 404, FRIEND_EXISTS: 409 }
const FEATURE_ERROR_STATUS = {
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

// Maps validated feature errors to JSON responses; returns null for unknown
// errors so the route can hand them to Express's 500 handler unchanged.
const sendFeatureError = (res, err) => {
  const status = FEATURE_ERROR_STATUS[err?.code]
  if (!status) return null
  const body = { error: err.message, code: err.code }
  if (err.code === 'INCOMPLETE_SETS' || err.code === 'EMPTY_SESSION') {
    body.incompleteCount = err.incompleteCount ?? 0
    body.incompleteIds = err.incompleteIds || []
  }
  return res.status(status).json(body)
}

const broadcastPkChange = (matchId) => broadcastRoom(env, `pk:${matchId}`, { type: 'changed', matchId })

const setSessionCookies = (req, res, token, csrfToken) => {
  const options = { maxAge: SESSION_MAX_AGE_SECS, httpOnly: true, secure: isSecureRequest(req), sameSite: cookieSameSite() }
  res.setHeader('Set-Cookie', [
    serializeCookie(SESSION_COOKIE, token, options),
    serializeCookie(CSRF_COOKIE, csrfToken, options),
  ])
}

const clearSessionCookies = (req, res) => {
  const secure = isSecureRequest(req)
  res.setHeader('Set-Cookie', [clearCookie(SESSION_COOKIE, secure), clearCookie(CSRF_COOKIE, secure)])
}

// Build absolute media URLs from configured origin, never from client-controlled
// Host / X-Forwarded-Proto headers. Local dev falls back to a localhost Host.
const buildMediaUrl = (req, id) => {
  const path = `/api/media/${encodeURIComponent(id)}`
  const configured = configuredApiOrigin()
  if (configured) return new URL(path, configured).toString()
  const host = String(req.get('host') ?? '').toLowerCase()
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) {
    return new URL(path, `${req.protocol}://${host}`).toString()
  }
  throw new Error('PUBLIC_API_ORIGIN must be configured to serve uploaded media URLs')
}

const isValidBodyweightForProfile = (value) => {
  const n = Number(value)
  return Number.isFinite(n) && n > 20 && n < 400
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
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
      const password = typeof req.body?.password === 'string' ? req.body.password : ''
      const genderRaw = req.body?.gender ?? null
      const gender = genderRaw === null ? null : String(genderRaw).trim().toLowerCase()
      const displayName = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 30) : ''
      if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required' })
      if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' })
      if (displayName.length < 2) return res.status(400).json({ error: 'Please enter your name (2-30 characters)' })
      if (gender !== null && !GENDERS.includes(gender)) {
        return res.status(400).json({ error: 'Gender must be male, female, or other' })
      }
      const bodyweight = Number(req.body?.bodyweight)
      if (!isValidBodyweightForProfile(bodyweight)) {
        return res.status(400).json({ error: 'bodyweight must be between 20 and 400' })
      }
      const bodyweightUnit = String(req.body?.bodyweightUnit || 'kg').toLowerCase()
      if (!BODYWEIGHT_UNITS.includes(bodyweightUnit)) {
        return res.status(400).json({ error: 'bodyweightUnit must be kg or lbs' })
      }
      const memeModeRaw = req.body?.memeMode
      const memeMode = memeModeRaw == null ? 'off' : String(memeModeRaw).trim().toLowerCase()
      if (!MEME_MODES.includes(memeMode)) {
        return res.status(400).json({ error: 'memeMode must be off, cat, dog, or both' })
      }
      const languageRaw = req.body?.language
      const language = languageRaw == null ? null : String(languageRaw).trim().toLowerCase()
      if (language !== null && language !== 'en' && language !== 'zh' && language !== 'es') {
        return res.status(400).json({ error: 'language must be en, zh, or es' })
      }
      // Survey answers collected in the signup wizard. Validated with the
      // same rules as the retake endpoint; bodyweight is required for every
      // signup so calorie estimates are available without a fallback.
      const questionnaireRaw = req.body?.questionnaire ?? null
      let questionnaire = null
      if (questionnaireRaw != null) {
        try {
          questionnaire = normalizeQuestionnaire(questionnaireRaw)
        } catch (err) {
          return res.status(400).json({ error: err.message })
        }
      }
      const existing = await db.getUserByEmail(email)
      if (existing) return res.status(409).json({ error: 'Email already registered' })
      const passwordHash = await hashPassword(password)
      const user = await db.createUser(email, passwordHash, gender, displayName, language, questionnaire, bodyweight, bodyweightUnit, memeMode)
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
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
      const password = typeof req.body?.password === 'string' ? req.body.password : ''
      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ error: 'Email and password are required' })
      }
      const user = await db.getUserByEmail(email)
      if (!user || !(await verifyPassword(password, user.passwordHash))) {
        return res.status(401).json({ error: 'Invalid email or password' })
      }
      const version = await db.getUserTokenVersion(user.id) ?? 0
      const token = await createToken(user.id, version)
      const csrfToken = createCsrfToken()
      setSessionCookies(req, res, token, csrfToken)
      const safeUser = { id: user.id, email: user.email, name: user.name ?? null, createdAt: user.createdAt, gender: user.gender ?? null, bodyweight: user.bodyweight ?? null, bodyweightUnit: user.bodyweightUnit || 'kg', unit: user.unit || 'kg', targetWeight: user.targetWeight ?? null, effortScale: user.effortScale || 'rir', timerSound: user.timerSound || 'beep', timerPlaySound: user.timerPlaySound ?? 1, timerVibrate: user.timerVibrate ?? 1, timerFlash: user.timerFlash ?? 0, showMuscleBubbles: user.showMuscleBubbles ?? 1, memeMode: user.memeMode || 'off', theme: user.theme || 'dark', friendCode: user.friendCode ?? null, language: user.language || 'en', schedule: user.schedule ?? null, questionnaire: user.questionnaire ?? null, questionnaireUpdatedAt: user.questionnaireUpdatedAt ?? null }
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
      await db.revokeUserTokens(req.userId)
      clearSessionCookies(req, res)
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/auth/me', requireAuth, async (req, res, next) => {
    try {
      const user = await db.getUserById(req.userId)
      if (!user) return res.status(404).json({ error: 'User not found' })
      res.json({ user })
    } catch (err) {
      next(err)
    }
  })

  app.put('/api/auth/profile', requireAuth, async (req, res, next) => {
    try {
      const body = req.body || {}
      const has = (key) => Object.prototype.hasOwnProperty.call(body, key)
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
      const updates = {}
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
        if (!MEME_MODES.includes(mode)) {
          return res.status(400).json({ error: 'memeMode must be off, cat, dog, or both' })
        }
        updates.memeMode = mode
      }
      if (hasTheme) {
        // Keep the account's theme aligned with the app so the monthly report
        // email uses the palette the user actually sees.
        const theme = String(body.theme || '').toLowerCase()
        if (!THEME_IDS.includes(theme)) {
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
        // Shape validation lives in normalizeSchedule (db.js) — bad plans fail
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
          const days = Number(p.daysPerWeek)
          if (!Number.isInteger(days) || days < 1 || days > 7) {
            return res.status(400).json({ error: 'daysPerWeek must be an integer from 1 to 7' })
          }
          if (!p.goal || !p.experience || !p.equipment) {
            return res.status(400).json({ error: 'goal, experience and equipment are required' })
          }
          if (!GOALS.includes(p.goal)) {
            return res.status(400).json({ error: `goal must be one of: ${GOALS.join(", ")}` })
          }
          if (!EXPERIENCE.includes(p.experience)) {
            return res.status(400).json({ error: `experience must be one of: ${EXPERIENCE.join(", ")}` })
          }
          const minutes = p.sessionMinutes == null || p.sessionMinutes === '' ? null : Number(p.sessionMinutes)
          if (minutes !== null && !isPositiveNumber(minutes)) {
            return res.status(400).json({ error: 'sessionMinutes must be a positive number' })
          }
          updates.plan = {
            goal: String(p.goal),
            experience: String(p.experience),
            daysPerWeek: days,
            equipment: String(p.equipment),
            sessionMinutes: minutes,
            generatePlan: !!p.generatePlan,
          }
        }
      }
      const user = await db.updateUserProfile(req.userId, updates)
      if (!user) return res.status(404).json({ error: 'User not found' })
      res.json({ user })
    } catch (err) {
      if (err?.code === 'EMAIL_TAKEN') {
        return res.status(409).json({ error: 'Email already in use' })
      }
      // normalizeSchedule validation errors surface as 400s.
      if (String(err?.message || '').startsWith('schedule')) {
        return res.status(400).json({ error: err.message })
      }
      next(err)
    }
  })

  app.delete('/api/auth/me', requireAuth, async (req, res, next) => {
    try {
      const ok = await db.deleteUser(req.userId)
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
      const rawAnswers = req.body?.answers
      const bodyweight = Number(rawAnswers?.bodyweight)
      if (!isValidBodyweightForProfile(bodyweight)) {
        return res.status(400).json({ error: 'bodyweight must be between 20 and 400' })
      }
      const bodyweightUnit = String(rawAnswers?.bodyweightUnit || 'kg').toLowerCase()
      if (!BODYWEIGHT_UNITS.includes(bodyweightUnit)) {
        return res.status(400).json({ error: 'bodyweightUnit must be kg or lbs' })
      }
      const answers = { ...(rawAnswers || {}) }
      delete answers.bodyweight
      delete answers.bodyweightUnit
      await db.updateUserProfile(req.userId, { bodyweight, bodyweightUnit })
      const user = await db.saveQuestionnaire(req.userId, answers)
      if (!user) return res.status(404).json({ error: 'User not found' })
      res.json({ user })
    } catch (err) {
      if (String(err?.message || '').includes('required')) {
        return res.status(400).json({ error: err.message })
      }
      next(err)
    }
  })

  // --- Friends (email / QR-code invites) ---

  app.get('/api/friends', requireAuth, async (req, res, next) => {
    try {
      res.json(await db.listFriendships(req.userId))
    } catch (err) {
      next(err)
    }
  })

  // Public-in-app profile lookup. Accepts a QR friend code or an email so the
  // client can show a profile card before sending a request. Only public
  // fields are returned; the requester cannot look itself up.
  app.get('/api/friends/lookup', requireAuth, async (req, res, next) => {
    try {
      const code = typeof req.query.code === 'string' ? req.query.code.trim() : ''
      const email = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : ''
      if (!code && !email) return res.status(400).json({ error: 'A friend code or email is required' })
      if (email && !isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required' })
      const user = code ? await db.getUserByFriendCode(code) : await db.getUserByEmail(email)
      if (!user || user.id === req.userId) {
        return res.status(404).json({ error: 'User not found', code: 'FRIEND_NOT_FOUND' })
      }
      res.json({ user: { id: user.id, name: user.name || user.email, friendCode: user.friendCode, gender: normalizeGender(user.gender) ?? null } })
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/friends/requests', requireAuth, async (req, res, next) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
      const code = typeof req.body?.code === 'string' ? req.body.code.trim() : ''
      if (!email && !code) return res.status(400).json({ error: 'An email or friend code is required' })
      if (email && !isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required' })
      const target = email ? await db.getUserByEmail(email) : await db.getUserByFriendCode(code)
      if (!target) return res.status(404).json({ error: 'No user found for that email or code', code: 'FRIEND_NOT_FOUND' })
      const list = await db.createFriendRequest(req.userId, target.id)
      // Wake the addressee's header badge instead of waiting for a refetch.
      broadcastRoom(env, `pk-user:${target.id}`, { type: 'friend-request' })
      res.status(201).json(list)
    } catch (err) {
      if (FRIEND_ERROR_STATUS[err?.code]) {
        return res.status(FRIEND_ERROR_STATUS[err.code]).json({ error: err.message, code: err.code })
      }
      next(err)
    }
  })

  app.post('/api/friends/requests/:id/accept', requireAuth, async (req, res, next) => {
    try {
      const pending = await env.DB
        .prepare("SELECT requester_id FROM friendships WHERE id = ? AND status = 'pending'")
        .bind(req.params.id)
        .first()
      const result = await db.respondFriendRequest(req.userId, req.params.id, true)
      if (!result) return res.status(404).json({ error: 'Friend request not found' })
      // The requester's sent list and header badge settle without a reload.
      if (pending?.requester_id && pending.requester_id !== req.userId) {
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
      const pending = await env.DB
        .prepare('SELECT requester_id FROM friendships WHERE id = ?')
        .bind(req.params.id)
        .first()
      if (!pending) return res.status(404).json({ error: 'Friend request not found' })
      const result = pending.requester_id === req.userId
        ? await db.cancelFriendRequest(req.userId, req.params.id)
        : await db.respondFriendRequest(req.userId, req.params.id, false)
      if (!result) return res.status(404).json({ error: 'Friend request not found' })
      res.json(result)
    } catch (err) {
      next(err)
    }
  })

  app.delete('/api/friends/:id', requireAuth, async (req, res, next) => {
    try {
      const result = await db.removeFriend(req.userId, req.params.id)
      if (!result) return res.status(404).json({ error: 'Friend not found' })
      res.json(result)
    } catch (err) {
      next(err)
    }
  })

  // --- Exercises (public) ---

  app.get('/api/exercises', optionalAuth, async (req, res, next) => {
    try {
      // No `limit` → legacy full array (search, sidebar, Programs, PK).
      // `limit` present → paginated object for the infinite-scroll lists.
      if (req.query.limit === undefined) {
        return res.json(await db.getExercises(req.userId || null))
      }
      const lang = ['en', 'zh', 'es'].includes(req.query.lang) ? req.query.lang : 'en'
      const sort = ['default', 'alpha', 'difficulty'].includes(req.query.sort) ? req.query.sort : 'default'
      res.json(await db.listExercisesPage(req.userId || null, {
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
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : ''
      const target = typeof req.body?.target === 'string' ? req.body.target.trim() : ''
      const equipment = typeof req.body?.equipment === 'string' ? req.body.equipment.trim() : ''
      const gifUrl = typeof req.body?.gifUrl === 'string' ? req.body.gifUrl.trim() : ''
      const instructions = typeof req.body?.instructions === 'string' ? req.body.instructions.trim() : ''
      const instructionsLang = ['zh', 'es'].includes(req.body?.instructionsLang) ? req.body.instructionsLang : 'en'
      const instructionSteps = Array.isArray(req.body?.instructionSteps)
        ? req.body.instructionSteps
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
      const cleanSteps = []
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
      res.status(201).json(await db.createExercise(req.userId, { name, category, target, equipment, gifUrl: gifUrl || null, instructionSteps: cleanSteps, instructions, instructionsLang }))
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/exercises/:id', optionalAuth, async (req, res, next) => {
    try {
      const ex = await db.getExercise(req.params.id, req.userId || null)
      if (!ex) return res.status(404).json({ error: 'Exercise not found' })
      res.json(ex)
    } catch (err) {
      next(err)
    }
  })

  app.put('/api/exercises/:id', requireAuth, async (req, res, next) => {
    try {
      const fields = {}
      if ('name' in (req.body || {})) {
        fields.name = typeof req.body.name === 'string' ? req.body.name.trim() : ''
        if (!fields.name) return res.status(400).json({ error: 'name is required' })
      }
      if ('instructions' in (req.body || {})) {
        fields.instructions = typeof req.body.instructions === 'string' ? req.body.instructions : ''
      }
      if ('instructionsLang' in (req.body || {})) {
        fields.instructionsLang = ['zh', 'es'].includes(req.body.instructionsLang) ? req.body.instructionsLang : 'en'
      }
      if (Object.keys(fields).length === 0) {
        return res.status(400).json({ error: 'Nothing to update' })
      }
      const ex = await db.updateExercise(req.userId, req.params.id, fields)
      if (!ex) return res.status(404).json({ error: 'Exercise not found' })
      res.json(ex)
    } catch (err) {
      next(err)
    }
  })

  app.delete('/api/exercises/:id', requireAuth, async (req, res, next) => {
    try {
      const ok = await db.deleteExercise(req.userId, req.params.id)
      if (!ok) return res.status(404).json({ error: 'Exercise not found' })
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  // --- Exercise media (uploaded custom-exercise GIFs) ---
  // GIF bytes are stored base64 in D1 (exercise_media) and served back through
  // the public GET /api/media/:id so <img> tags can load them without auth
  // headers. Ids are unguessable UUIDs — same trust model as pasted URLs.

  // Raw bytes must fit a D1 row after base64 inflation (~x4/3); D1 caps rows
  // at 2,000,000 bytes, so uploads are capped well below that.
  const MAX_GIF_BYTES = 1400000

  app.post('/api/media', requireAuth, express.raw({ type: 'image/*', limit: '4mb' }), async (req, res, next) => {
    try {
      const buf = Buffer.isBuffer(req.body) ? req.body : null
      if (!buf || buf.length === 0) {
        return res.status(400).json({ error: 'GIF file body is required (Content-Type image/gif)' })
      }
      if (buf.length > MAX_GIF_BYTES) {
        return res.status(413).json({ error: 'GIF is too large (max 1.4 MB)' })
      }
      // Magic bytes gate: renamed non-GIF uploads are rejected.
      const magic = buf.subarray(0, 6).toString('latin1')
      if (magic !== 'GIF87a' && magic !== 'GIF89a') {
        return res.status(400).json({ error: 'Only GIF files are supported' })
      }
      const media = await db.createMedia(req.userId, 'image/gif', buf.toString('base64'))
      // Absolute http(s) URL keeps exercises.gif_url validation/display untouched.
      res.status(201).json({ id: media.id, url: buildMediaUrl(req, media.id) })
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/media/:id', async (req, res, next) => {
    try {
      const media = await db.getMedia(req.params.id)
      if (!media) return res.status(404).json({ error: 'Media not found' })
      const buf = Buffer.from(media.data, 'base64')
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
  const coverRequests = new Map()
  const COVER_LIMIT = 30
  const COVER_WINDOW_MS = 60_000

  app.get('/api/gif-cover', async (req, res, next) => {
    try {
      const now = Date.now()
      const ip = String(req.get('cf-connecting-ip') ?? req.ip ?? 'unknown')
      const recent = (coverRequests.get(ip) ?? []).filter((at) => now - at < COVER_WINDOW_MS)
      if (recent.length >= COVER_LIMIT) {
        return res.status(429).json({ error: 'Too many cover requests' })
      }
      recent.push(now)
      coverRequests.set(ip, recent)
      if (coverRequests.size > 1000) coverRequests.delete(coverRequests.keys().next().value)

      const rawUrl = String(req.query.url ?? '').trim()
      if (!rawUrl || rawUrl.length > 1000) {
        return res.status(400).json({ error: 'url must be an http(s) URL under 1000 characters' })
      }
      let url
      try {
        url = validateFetchUrl(rawUrl)
      } catch {
        return res.status(400).json({ error: 'url host is not allowed' })
      }

      // Cache API: one decode per unique URL, then pure cache hits.
      const cacheKey = new Request(`https://gif-cover.internal/${encodeURIComponent(url.toString())}`)
      const cache = typeof caches !== 'undefined' ? caches.default : null
      if (cache) {
        const hit = await cache.match(cacheKey)
        if (hit) {
          const buf = Buffer.from(await hit.arrayBuffer())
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

      // onlyExtractFirstFrame = true → decode just frame 0, minimal CPU.
      const frame = await Image.decode(new Uint8Array(buf), true)
      const png = await frame.encode()

      if (cache) {
        await cache.put(cacheKey, new Response(png, {
          headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' },
        }))
      }
      res.setHeader('Content-Type', 'image/png')
      res.setHeader('Cache-Control', 'public, max-age=86400')
      res.setHeader('Content-Length', String(png.byteLength))
      res.send(Buffer.from(png))
    } catch (err) {
      // Failed SSRF checks are client errors, never internal details.
      if (/not allowed|dns|redirect|protocol|credentials/i.test(String(err?.message))) {
        return res.status(400).json({ error: 'url is not allowed' })
      }
      next(err)
    }
  })

  // --- Workout lists (protected) ---

  app.get('/api/workoutlists', requireAuth, async (req, res, next) => {
    try {
      res.json(await db.listWorkoutLists(req.userId))
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/workoutlists', requireAuth, async (req, res, next) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
      if (!name) return res.status(400).json({ error: 'name is required' })
      const exerciseId = typeof req.body?.exerciseId === 'string' ? req.body.exerciseId : undefined
      // Preset/plan creation sends the whole exercise sequence (with
      // prescribed sets/reps + rest settings) in one call.
      let exercises = null
      if (Array.isArray(req.body?.exercises)) {
        if (req.body.exercises.length > 30) {
          return res.status(400).json({ error: 'exercises must contain at most 30 entries' })
        }
        exercises = req.body.exercises
          .filter((entry) => entry && typeof entry.exerciseId === 'string' && entry.exerciseId)
          .map((entry) => ({
            exerciseId: entry.exerciseId,
            restSecs: entry.restSecs,
            prescribedSets: entry.prescribedSets,
            prescribedReps: entry.prescribedReps,
          }))
      }
      res.status(201).json(await db.createWorkoutList(req.userId, name, exerciseId, exercises))
    } catch (err) {
      if (err?.code === 'WORKOUT_NAME_CONFLICT') {
        return res.status(409).json({
          error: err.message || 'A workout with this name already exists',
          existing: err.existing || undefined,
        })
      }
      next(err)
    }
  })

  app.put('/api/workoutlists/:id', requireAuth, async (req, res, next) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
      if (!name) return res.status(400).json({ error: 'name is required' })
      const list = await db.renameWorkoutList(req.userId, req.params.id, name)
      if (!list) return res.status(404).json({ error: 'Workout list not found' })
      res.json(list)
    } catch (err) {
      if (err?.code === 'WORKOUT_NAME_CONFLICT') {
        return res.status(409).json({
          error: err.message || 'A workout with this name already exists',
          existing: err.existing || undefined,
        })
      }
      next(err)
    }
  })

  app.delete('/api/workoutlists/:id', requireAuth, async (req, res, next) => {
    try {
      const ok = await db.deleteWorkoutList(req.userId, req.params.id)
      if (!ok) return res.status(404).json({ error: 'Workout list not found' })
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/workoutlists/:id/exercises', requireAuth, async (req, res, next) => {
    try {
      const exerciseId = typeof req.body?.exerciseId === 'string' ? req.body.exerciseId : ''
      if (!exerciseId) return res.status(400).json({ error: 'exerciseId is required' })
      // Optional preset prescription carried with a single-exercise add.
      const prescription = {}
      if ('restSecs' in (req.body || {})) prescription.restSecs = req.body.restSecs
      if ('prescribedSets' in (req.body || {})) prescription.prescribedSets = req.body.prescribedSets
      if ('prescribedReps' in (req.body || {})) prescription.prescribedReps = req.body.prescribedReps
      const list = await db.addExerciseToList(
        req.userId,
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
      const list = await db.removeExerciseFromList(req.userId, req.params.id, req.params.exerciseId)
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
      const order = Array.isArray(req.body?.order) ? req.body.order : null
      if (!order || order.length === 0) {
        return res.status(400).json({ error: 'order must be a non-empty array of exercise ids' })
      }
      if (order.some((id) => typeof id !== 'string' || !id)) {
        return res.status(400).json({ error: 'order must contain exercise ids' })
      }
      const list = await db.reorderListExercises(req.userId, req.params.id, order)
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
      const body = req.body ?? {}
      const settings = {}
      if ('restSecs' in body) settings.restSecs = body.restSecs
      if ('restEnabled' in body) settings.restEnabled = body.restEnabled
      if ('rirEnabled' in body) settings.rirEnabled = body.rirEnabled
      if ('prescribedSets' in body) settings.prescribedSets = body.prescribedSets
      if ('prescribedReps' in body) settings.prescribedReps = body.prescribedReps
      if (Object.keys(settings).length === 0) {
        return res.status(400).json({ error: 'Nothing to update' })
      }
      const list = await db.updateExerciseSettings(req.userId, req.params.id, req.params.exerciseId, settings)
      if (!list) return res.status(404).json({ error: 'Workout list or exercise not found' })
      res.json(list)
    } catch (err) {
      if (err?.message?.includes('restSecs') || err?.message?.includes('RIR logging does not apply')) {
        return res.status(400).json({ error: err.message })
      }
      next(err)
    }
  })

  // --- Workout Sessions (protected) ---

  app.post('/api/workoutlists/:id/sessions', requireAuth, async (req, res, next) => {
    try {
      const session = await db.createSession(req.userId, req.params.id)
      if (!session) return res.status(404).json({ error: 'Workout list not found' })
      res.status(201).json(session)
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/workoutlists/:id/sessions', requireAuth, async (req, res, next) => {
    try {
      const sessions = await db.listSessionsForList(req.userId, req.params.id)
      if (sessions === null) return res.status(404).json({ error: 'Workout list not found' })
      res.json(sessions)
    } catch (err) {
      next(err)
    }
  })

  // All sessions across live and deleted workout lists — feeds the journal.
  app.get('/api/sessions', requireAuth, async (req, res, next) => {
    try {
      res.json(await db.listAllSessionsForUser(req.userId))
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/sessions/:sessionId', requireAuth, async (req, res, next) => {
    try {
      const session = await db.getOwnedSession(req.userId, req.params.sessionId)
      if (!session) return res.status(404).json({ error: 'Session not found' })
      res.json(session)
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/sessions/:sessionId/sets', requireAuth, async (req, res, next) => {
    try {
      const { exerciseId, setNumber, reps, weight, weightUnit, rir, effortScale } = req.body ?? {}
      if (!exerciseId) return res.status(400).json({ error: 'exerciseId is required' })
      if (setNumber == null) return res.status(400).json({ error: 'setNumber is required' })
      const scale = req.body?.effort_scale ?? effortScale
      const session = await db.logSet(req.userId, req.params.sessionId, exerciseId, setNumber, reps, weight, weightUnit, rir, scale)
      if (!session) return res.status(404).json({ error: 'Session not found or already completed' })
      res.json(session)
    } catch (err) {
      if (err?.message?.includes('rir')) {
        return res.status(400).json({ error: err.message })
      }
      next(err)
    }
  })

  app.delete('/api/sessions/:sessionId/sets/:setId', requireAuth, async (req, res, next) => {
    try {
      const session = await db.deleteSet(req.userId, req.params.sessionId, req.params.setId)
      if (!session) return res.status(404).json({ error: 'Session not found or already completed' })
      res.json(session)
    } catch (err) {
      next(err)
    }
  })

  app.put('/api/sessions/:sessionId/sets/:setId', requireAuth, async (req, res, next) => {
    try {
      const { reps, weight, weightUnit, rir, effortScale } = req.body ?? {}
      const scale = req.body?.effort_scale ?? effortScale
      const session = await db.updateSet(req.userId, req.params.sessionId, req.params.setId, reps, weight, weightUnit, rir, scale)
      if (!session) return res.status(404).json({ error: 'Session not found or already completed' })
      res.json(session)
    } catch (err) {
      if (err?.message?.includes('rir')) {
        return res.status(400).json({ error: err.message })
      }
      next(err)
    }
  })

  app.put('/api/sessions/:sessionId/complete', requireAuth, async (req, res, next) => {
    try {
      const session = await db.completeSession(req.userId, req.params.sessionId)
      if (!session) return res.status(404).json({ error: 'Session not found' })
      res.json(session)
    } catch (err) {
      if (err?.code === 'INCOMPLETE_SETS' || err?.code === 'EMPTY_SESSION') {
        return res.status(400).json({
          error: err.message,
          code: err.code,
          incompleteCount: err.incompleteCount ?? 0,
          incompleteIds: err.incompleteIds || [],
        })
      }
      next(err)
    }
  })

  app.put('/api/sessions/:sessionId/bodyweight', requireAuth, async (req, res, next) => {
    try {
      const { bodyweight, bodyweightUnit } = req.body ?? {}
      const session = await db.updateSessionBodyweight(req.userId, req.params.sessionId, bodyweight ?? null, bodyweightUnit || 'kg')
      if (!session) return res.status(404).json({ error: 'Session not found' })
      res.json(session)
    } catch (err) {
      if (String(err?.message || '').includes('bodyweight')) {
        return res.status(400).json({ error: err.message })
      }
      next(err)
    }
  })

  // --- Weigh-in history (journal bodyweight card) ---

  app.get('/api/bodyweight', requireAuth, async (req, res, next) => {
    try {
      res.json(await db.listWeighIns(req.userId))
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/bodyweight', requireAuth, async (req, res, next) => {
    try {
      const { weight, unit, loggedAt } = req.body ?? {}
      if (weight === undefined || weight === null || weight === '') {
        return res.status(400).json({ error: 'weight is required' })
      }
      res.status(201).json(await db.logWeighIn(req.userId, weight, unit || 'kg', loggedAt || null))
    } catch (err) {
      if (String(err?.message || '').includes('weight') || String(err?.message || '').includes('logged_at')) {
        return res.status(400).json({ error: err.message })
      }
      next(err)
    }
  })

  app.delete('/api/bodyweight/:id', requireAuth, async (req, res, next) => {
    try {
      const result = await db.deleteWeighIn(req.userId, req.params.id)
      if (!result) return res.status(404).json({ error: 'Weigh-in not found' })
      res.json(result)
    } catch (err) {
      next(err)
    }
  })

  app.put('/api/bodyweight/goal', requireAuth, async (req, res, next) => {
    try {
      const { targetWeight } = req.body ?? {}
      const value = targetWeight === null || targetWeight === '' ? null : Number(targetWeight)
      const user = await db.setTargetWeight(req.userId, value)
      res.json({ user })
    } catch (err) {
      if (String(err?.message || '').includes('target weight')) {
        return res.status(400).json({ error: err.message })
      }
      next(err)
    }
  })

  app.delete('/api/sessions/:sessionId', requireAuth, async (req, res, next) => {
    try {
      const ok = await db.deleteSession(req.userId, req.params.sessionId)
      if (!ok) return res.status(404).json({ error: 'Session not found' })
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  app.delete('/api/workoutlists/:id/sessions', requireAuth, async (req, res, next) => {
    try {
      const result = await db.deleteSessionsForList(req.userId, req.params.id)
      if (result === null) return res.status(404).json({ error: 'Workout list not found' })
      res.json({ ok: true, ...result })
    } catch (err) {
      next(err)
    }
  })

  // --- PK matches (accepted friends only) ---

  app.post('/api/pk/matches', requireAuth, async (req, res, next) => {
    try {
      const friendId = typeof req.body?.friendId === 'string' ? req.body.friendId : ''
      if (!friendId) return res.status(400).json({ error: 'friendId is required' })
      const match = await db.createPkMatch(req.userId, friendId)
      broadcastPkChange(match.id)
      // The invited friend is not in the match room yet: their user room carries
      // the invitation to the Friends list and the header badge.
      broadcastRoom(env, `pk-user:${friendId}`, { type: 'pk-invited', matchId: match.id })
      res.status(201).json({ match })
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  app.get('/api/pk/matches', requireAuth, async (req, res, next) => {
    try {
      res.json({ matches: await db.listPkMatches(req.userId) })
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  app.get('/api/pk/matches/:id', requireAuth, async (req, res, next) => {
    try {
      const match = await db.getPkMatch(req.userId, req.params.id)
      if (!match) return res.status(404).json({ error: 'PK match not found' })
      res.json({ match })
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  // History cleanup for a finished match. Both participants' lists drop the
  // row so neither keeps a result the other no longer sees.
  app.delete('/api/pk/matches/:id', requireAuth, async (req, res, next) => {
    try {
      const result = await db.deletePkMatchForUser(req.userId, req.params.id)
      if (!result) return res.status(404).json({ error: 'PK match not found' })
      for (const userId of [req.userId, ...result.otherIds]) {
        broadcastRoom(env, `pk-user:${userId}`, { type: 'pk-removed', matchId: req.params.id })
      }
      res.json({ ok: true })
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  app.post('/api/pk/matches/:id/respond', requireAuth, async (req, res, next) => {
    try {
      if (typeof req.body?.accept !== 'boolean') {
        return res.status(400).json({ error: 'accept must be a boolean' })
      }
      const matchId = req.params.id
      const { match, deleted, otherId } = await db.respondPkMatch(req.userId, matchId, req.body.accept)
      if (deleted) {
        // The row is gone, so watchers on the invitation page are told it ended
        // and the creator's list is nudged to refetch it away.
        const actor = await db.getUserById(req.userId)
        const byName = actor?.name || actor?.email || ''
        broadcastRoom(env, `pk:${matchId}`, { type: 'pk-declined', matchId, by: req.userId, byName })
        broadcastRoom(env, `pk-user:${otherId}`, { type: 'pk-declined', matchId, by: req.userId, byName })
        return res.json({ match: null })
      }
      broadcastPkChange(match.id)
      res.json({ match })
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  app.post('/api/pk/matches/:id/cancel', requireAuth, async (req, res, next) => {
    try {
      const matchId = req.params.id
      const { match, deleted, otherId } = await db.cancelPkMatch(req.userId, matchId)
      if (deleted) {
        // Notify an opponent who already has the invite open, and drop the
        // stale entry from their Friends -> PK matches list.
        const actor = await db.getUserById(req.userId)
        const byName = actor?.name || actor?.email || ''
        broadcastRoom(env, `pk:${matchId}`, { type: 'pk-cancelled', matchId, by: req.userId, byName })
        broadcastRoom(env, `pk-user:${otherId}`, { type: 'pk-cancelled', matchId, by: req.userId, byName })
        return res.json({ match: null })
      }
      broadcastPkChange(match.id)
      res.json({ match })
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  app.post('/api/pk/matches/:id/exercises', requireAuth, async (req, res, next) => {
    try {
      const exerciseId = typeof req.body?.exerciseId === 'string' ? req.body.exerciseId : ''
      if (!exerciseId) return res.status(400).json({ error: 'exerciseId is required' })
      const match = await db.proposePkExercise(req.userId, req.params.id, exerciseId)
      broadcastPkChange(match.id)
      res.json({ match })
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  app.post('/api/pk/matches/:id/exercises/:proposalId/respond', requireAuth, async (req, res, next) => {
    try {
      if (typeof req.body?.approve !== 'boolean') {
        return res.status(400).json({ error: 'approve must be a boolean' })
      }
      const match = await db.respondPkExercise(req.userId, req.params.id, req.params.proposalId, req.body.approve)
      broadcastPkChange(match.id)
      res.json({ match })
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  app.post('/api/pk/matches/:id/ready', requireAuth, async (req, res, next) => {
    try {
      const result = await db.readyPkMatch(req.userId, req.params.id)
      broadcastPkChange(result.match.id)
      res.json(result)
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  app.post('/api/pk/matches/:id/finish', requireAuth, async (req, res, next) => {
    try {
      const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : ''
      if (!sessionId) return res.status(400).json({ error: 'sessionId is required' })
      const match = await db.finishPkMatch(req.userId, req.params.id, sessionId)
      broadcastPkChange(match.id)
      res.json({ match })
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  // --- Throw effects ---

  app.post('/api/throws', requireAuth, async (req, res, next) => {
    try {
      const throwItem = await db.createThrow(req.userId, req.body ?? {})
      const message = { type: 'throw', throw: throwItem }
      broadcastRoom(env, `throw:${throwItem.toUserId}`, message)
      broadcastRoom(env, `throw:${throwItem.fromUserId}`, message)
      res.status(201).json({ throw: throwItem })
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  app.get('/api/throws/inbox', requireAuth, async (req, res, next) => {
    try {
      res.json({ throws: await db.listThrowInbox(req.userId) })
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  // --- Points shop ---

  app.get('/api/points', requireAuth, async (req, res, next) => {
    try {
      res.json(await db.getPointsState(req.userId))
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/points/redeem', requireAuth, async (req, res, next) => {
    try {
      const state = await db.redeemShopItem(req.userId, req.body?.type)
      res.status(201).json(state)
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  app.post('/api/throws/:id/played', requireAuth, async (req, res, next) => {
    try {
      const ok = await db.markThrowPlayed(req.userId, req.params.id)
      if (!ok) return res.status(404).json({ error: 'Throw not found' })
      res.json({ ok: true })
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  // --- Realtime ticket (websocket upgrade is handled in worker.js) ---

  app.get('/api/realtime/ticket', requireAuth, async (req, res, next) => {
    try {
      const room = typeof req.query.room === 'string' ? req.query.room.trim() : ''
      const ticket = await db.createRealtimeTicket(req.userId, room)
      res.json(ticket)
    } catch (err) {
      if (sendFeatureError(res, err)) return
      next(err)
    }
  })

  // GitHub Pages is the only frontend. This Worker serves API routes only, so
  // opening the workers.dev origin directly gets a clean 404 instead of a
  // second copy of the app.
  app.use((req, res) => {
    res.status(404).json({ error: 'Not found', path: req.path })
  })

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    console.error(err)
    res.status(500).json({ error: 'Internal server error' })
  })

  return app
}
