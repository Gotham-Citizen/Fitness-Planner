import { env } from 'cloudflare:workers'

import exerciseNamesEs from './curated/exercise-names-es.json'
import { CUSTOM_EQUIPMENT_KEY, equipmentGroupRawValues, knownNonOtherEquipmentRawValues } from '../shared/equipment.js'
import { isPositiveNumber } from './validate.js'
import { scorePkMatch } from './pkScoring.js'
import { hasReps, hasWeight } from '../shared/setRules.js'
import { normalizeDisplayName, normalizeEffortScale, normalizeGender, normalizeMemeMode, normalizeTheme } from '../shared/normalize.js'

// The weekly demo reset preserves this QA account and all of its rows.
const PERMANENT_TEST_EMAIL = 'permanent-test@example.com'

function friendError(code, message) {
  const err = new Error(message)
  err.code = code
  return err
}

const THROW_TYPES = ['egg', 'tomato', 'rose', 'cabbage']
const REALTIME_ROOM_RE = /^(pk-user|pk|throw):[A-Za-z0-9_-]+$/
const REALTIME_TICKET_TTL_MS = 60_000

// A participant who pressed ready waits this long for the opponent before the
// match is closed as a timeout, so nobody sits on the waiting screen forever.
const PK_READY_TIMEOUT_MS = 120_000

const featureError = (code, message) => friendError(code, message)

// --- Points shop ---
// One 20-point award for the first finished session of a UTC day, 5 points per
// ranking (personal record) broken in a session, and 1 point for opening the
// site on a new day. These costs are what a redeem spends.
const POINTS_SESSION_DAILY = 20
const POINTS_PER_RECORD = 5
const POINTS_VISIT_DAILY = 1
const SHOP_ITEM_COSTS = Object.freeze({ egg: 2, tomato: 3, cabbage: 5, rose: 5 })

const utcDayKey = (date = new Date()) => date.toISOString().slice(0, 10)

const toKgWeight = (weight, unit) => {
  const w = Number(weight)
  if (!Number.isFinite(w) || w <= 0) return null
  return String(unit).toLowerCase() === 'lbs' ? w * 0.45359237 : w
}

// Epley estimate, kept in step with src/lib/personalRecords.js.
const estimateOneRepMax = (kg, reps) => {
  const r = Number(reps)
  if (!Number.isFinite(r) || r <= 0) return null
  return r === 1 ? kg : kg * (1 + r / 30)
}

const toPkProposal = (row) => ({
  id: row.id,
  exerciseId: row.exercise_id,
  name: row.name ?? null,
  category: row.category ?? null,
  equipment: row.equipment ?? null,
  proposedBy: row.proposed_by,
  status: row.status,
  createdAt: row.created_at,
  respondedAt: row.responded_at ?? null,
})

const toThrow = (row) => ({
  id: row.id,
  fromUserId: row.from_user_id,
  toUserId: row.to_user_id,
  fromName: row.from_name ?? null,
  type: row.type,
  count: Number(row.count),
  source: row.source ?? null,
  matchId: row.match_id ?? null,
  createdAt: row.created_at,
  playedAt: row.played_at ?? null,
})

const SELECT_PK_PARTICIPANTS =
  `SELECT p.*, u.name AS user_name, u.email AS user_email, u.gender AS user_gender
     FROM pk_participants p JOIN users u ON u.id = p.user_id
    WHERE p.match_id = ?`

// Repairs a match where both sides confirmed ready but neither request saw the
// other's confirmation (simultaneous ready calls). The later ready stamp wins,
// so both sessions still share one start time.
const promotePkWaitingMatch = async (match, participants) => {
  if (match.status !== 'waiting') return null
  if (participants.length !== 2) return null
  if (!participants.every((p) => p.ready_at)) return null
  const startedAt = new Date(Math.max(...participants.map((p) => Date.parse(p.ready_at) || 0))).toISOString()
  const statements = [
    env.DB.prepare("UPDATE pk_matches SET status = 'active', started_at = ? WHERE id = ? AND status = 'waiting'")
      .bind(startedAt, match.id),
    env.DB.prepare("UPDATE pk_participants SET status = 'active' WHERE match_id = ?").bind(match.id),
  ]
  for (const participant of participants) {
    if (!participant.session_id) continue
    statements.push(
      env.DB.prepare('UPDATE workout_sessions SET started_at = ? WHERE id = ?')
        .bind(startedAt, participant.session_id),
    )
  }
  await env.DB.batch(statements)
  return { startedAt }
}

// Closes a match whose ready half was never confirmed by the opponent. Called
// lazily from reads so a waiting match cannot outlive the timeout, even when
// both clients are offline. Returns the terminal fields when it fired.
const expirePkWaitingMatch = async (match, participants) => {
  if (match.status !== 'waiting') return null
  const ready = participants.filter((p) => p.ready_at)
  if (ready.length === 0 || ready.length === participants.length) return null
  const since = Math.min(...ready.map((p) => Date.parse(p.ready_at) || 0))
  if (!since || Date.now() - since < PK_READY_TIMEOUT_MS) return null
  const finishedAt = new Date().toISOString()
  const result = JSON.stringify({ winnerId: null, reason: 'start-timeout' })
  await env.DB.batch([
    env.DB.prepare("UPDATE pk_matches SET status = 'cancelled', finished_at = ?, result = ? WHERE id = ? AND status = 'waiting'")
      .bind(finishedAt, result, match.id),
    env.DB.prepare("UPDATE pk_participants SET status = 'cancelled' WHERE match_id = ?").bind(match.id),
  ])
  return { finishedAt, result }
}

const getPkContext = async (userId, matchId) => {
  const match = await env.DB.prepare('SELECT * FROM pk_matches WHERE id = ?').bind(matchId).first()
  if (!match) throw featureError('PK_NOT_FOUND', 'PK match not found')
  const { results: participants } = await env.DB.prepare(SELECT_PK_PARTICIPANTS).bind(matchId).all()
  const self = participants.find((p) => p.user_id === userId)
  const other = participants.find((p) => p.user_id !== userId)
  if (!self || !other) throw featureError('PK_FORBIDDEN', 'You are not part of this PK match')
  return { match, self, other, participants }
}

function parseJson(text, fallback) {
  if (typeof text !== 'string' || text.length === 0) return fallback
  try {
    return JSON.parse(text)
  } catch {
    return fallback
  }
}

// Compact catalog row: the instruction bodies are the bulk of the exercise
// payload, so the library list omits them and fetches them per movement on open.
function toExerciseSummary(row) {
  return {
    id: row.id,
    name: row.name,
    nameZh: row.name_zh ?? null,
    nameEs: row.name_es ?? null,
    namePinyin: row.name_pinyin ?? null,
    nameInitials: row.name_initials ?? null,
    category: row.category,
    target: row.target,
    equipment: row.equipment,
    muscle_group: row.muscle_group,
    secondary_muscles: parseJson(row.secondary_muscles, []),
    image: row.image,
    gif_url: row.gif_url,
    difficulty: row.difficulty ?? 1,
    user_id: row.user_id ?? null,
  }
}

function toExercise(row) {
  return {
    ...toExerciseSummary(row),
    instructions: parseJson(row.instructions, {}),
    instruction_steps: parseJson(row.instruction_steps, {}),
  }
}

function toListExercise(row) {
  const rawSecs = Number(row.rest_secs)
  const restSecs = Number.isFinite(rawSecs) ? Math.min(1800, Math.max(5, Math.round(rawSecs))) : 60
  return {
    id: row.id,
    name: row.name,
    nameZh: row.name_zh ?? null,
    nameEs: row.name_es ?? null,
    namePinyin: row.name_pinyin ?? null,
    nameInitials: row.name_initials ?? null,
    category: row.category,
    target: row.target,
    equipment: row.equipment,
    image: row.image,
    gif_url: row.gif_url,
    restSecs,
    restEnabled: row.rest_enabled === null || row.rest_enabled === undefined ? true : Number(row.rest_enabled) !== 0,
    rirEnabled: row.rir_enabled === null || row.rir_enabled === undefined ? false : Number(row.rir_enabled) !== 0,
    prescribedSets: row.prescribed_sets ?? null,
    prescribedReps: row.prescribed_reps ?? null,
    // MovementDetail parity: the active session renders the same title / GIF /
    // instruction classes as the library detail view, so list exercises carry
    // the same instructional payload as the base catalog rows.
    secondary_muscles: parseJson(row.secondary_muscles, []),
    instructions: parseJson(row.instructions, {}),
    instruction_steps: parseJson(row.instruction_steps, {}),
    difficulty: row.difficulty ?? 1,
  }
}

// RIR (reps in reserve) rating: null/undefined/'' = unrated, 0 = set taken to
// failure. Throws on out-of-range values so bad input fails loudly.
function normalizeRir(value) {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0 || n > 10) throw new Error('rir must be between 0 and 10')
  return n
}

function normalizeLanguage(value) {
  const v = String(value ?? '').trim().toLowerCase()
  return ['zh', 'es'].includes(v) ? v : 'en'
}

// --- Plan & schedule (fixed week / rotation) -------------------------------

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6]

// Validates + normalizes the plan & schedule blob stored on the user. Null
// clears it. Shape:
//   fixed:    { mode:'fixed', weekStartsOn, fixed: { '0'..'6': listId|null } }
//   rotation: { mode:'rotation', weekStartsOn, rotation: [entry...],
//               rotationStartedAt: 'YYYY-MM-DD' }
// Entries are { type:'workout', listId } or { type:'rest' }; the sequence
// loops. Unknown list ids are kept as-is (the UI flags missing routines —
// lists can be deleted after scheduling).
export function normalizeSchedule(value) {
  if (value == null) return null
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('schedule must be an object')
  }
  const weekStartsOn = Number(value.weekStartsOn)
  if (!Number.isInteger(weekStartsOn) || !WEEKDAYS.includes(weekStartsOn)) {
    throw new Error('schedule.weekStartsOn must be 0-6')
  }
  const out = { weekStartsOn }

  if (value.mode === 'fixed') {
    out.mode = 'fixed'
    const raw = typeof value.fixed === 'object' && value.fixed !== null ? value.fixed : {}
    const fixed = {}
    for (const day of WEEKDAYS) {
      const listId = raw[String(day)] ?? raw[day]
      if (listId == null || listId === '') continue
      if (typeof listId !== 'string') throw new Error('schedule.fixed values must be list ids or null')
      fixed[String(day)] = listId
    }
    out.fixed = fixed
    return out
  }

  if (value.mode === 'rotation') {
    out.mode = 'rotation'
    if (!Array.isArray(value.rotation) || value.rotation.length === 0) {
      throw new Error('schedule.rotation must contain at least one entry')
    }
    if (value.rotation.length > 60) {
      throw new Error('schedule.rotation must contain at most 60 entries')
    }
    out.rotation = value.rotation.map((entry) => {
      if (!entry || typeof entry !== 'object') throw new Error('each rotation entry must be an object')
      if (entry.type === 'rest') return { type: 'rest' }
      if (entry.type === 'workout') {
        if (typeof entry.listId !== 'string' || !entry.listId.trim()) {
          throw new Error('rotation workout entries need a listId')
        }
        return { type: 'workout', listId: entry.listId.trim() }
      }
      throw new Error('rotation entry type must be "workout" or "rest"')
    })
    const started = typeof value.rotationStartedAt === 'string' ? value.rotationStartedAt.trim() : ''
    if (!/^\d{4}-\d{2}-\d{2}$/.test(started) || Number.isNaN(Date.parse(started))) {
      throw new Error('schedule.rotationStartedAt must be a YYYY-MM-DD date')
    }
    out.rotationStartedAt = started
    return out
  }

  throw new Error('schedule.mode must be "fixed" or "rotation"')
}

const TIMER_SOUNDS = ['off', 'beep', 'chime', 'bell']

function normalizeTimerSound(value) {
  const v = String(value ?? '').trim().toLowerCase()
  return TIMER_SOUNDS.includes(v) ? v : 'beep'
}

// --- Questionnaire (goal onboarding; refillable) ---
// Answers are validated + normalized server-side and stored as JSON.

const QUESTIONNAIRE_GOALS = ['slim', 'strength', 'build', 'endurance']
const QUESTIONNAIRE_EXPERIENCE = ['beginner', 'intermediate', 'advanced']
const QUESTIONNAIRE_EQUIPMENT = ['gym', 'dumbbell', 'bodyweight', 'band']
const QUESTIONNAIRE_SCHEDULE_MODES = ['fixed', 'rotation']
const QUESTIONNAIRE_FOCUS = ['full-body', 'chest', 'back', 'legs', 'shoulders', 'arms', 'core', 'cardio']
const QUESTIONNAIRE_SESSION_MINUTES = [30, 45, 60, 90, 120, 150, 180]

function normalizeFocus(raw) {
  if (!Array.isArray(raw)) return ['full-body']
  const selected = raw.filter((item) => QUESTIONNAIRE_FOCUS.includes(item))
  if (!selected.length || selected.includes('full-body')) return ['full-body']
  return [...new Set(selected)]
}

export function normalizeQuestionnaire(answers) {
  if (answers == null || typeof answers !== 'object' || Array.isArray(answers)) return null
  const goal = QUESTIONNAIRE_GOALS.includes(answers.goal) ? answers.goal : null
  const experience = QUESTIONNAIRE_EXPERIENCE.includes(answers.experience) ? answers.experience : null
  const scheduleMode = QUESTIONNAIRE_SCHEDULE_MODES.includes(answers.scheduleMode) ? answers.scheduleMode : 'fixed'
  const workoutDaysRaw = Number(answers.workoutDays)
  const workoutDays = Number.isFinite(workoutDaysRaw) && workoutDaysRaw >= 1 && workoutDaysRaw <= 6
    ? Math.round(workoutDaysRaw)
    : 2
  const restDaysRaw = Number(answers.restDays)
  const restDays = Number.isFinite(restDaysRaw) && restDaysRaw >= 1 && restDaysRaw <= 6
    ? Math.round(restDaysRaw)
    : 1
  // Rotation answers carry their frequency in workoutDays; older clients only
  // send daysPerWeek, so that still works for fixed schedules.
  const days = Number(answers.daysPerWeek ?? (scheduleMode === 'rotation' ? workoutDays : undefined))
  const daysPerWeek = Number.isFinite(days) && days >= 1 && days <= 6 ? Math.round(days) : null
  const equipment = QUESTIONNAIRE_EQUIPMENT.includes(answers.equipment) ? answers.equipment : null
  const mins = Number(answers.sessionMinutes)
  const sessionMinutes = QUESTIONNAIRE_SESSION_MINUTES.includes(mins) ? mins : null
  if (!goal || !experience || !daysPerWeek || !equipment) {
    throw new Error('goal, experience, daysPerWeek, and equipment are required')
  }
  const out = {
    goal,
    experience,
    scheduleMode,
    daysPerWeek,
    workoutDays,
    restDays,
    equipment,
    focus: normalizeFocus(answers.focus),
  }
  if (sessionMinutes) out.sessionMinutes = sessionMinutes
  return out
}

function parsePlan(raw) {
  if (!raw) return null
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function toUser(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name ?? null,
    createdAt: row.created_at,
    gender: row.gender ? normalizeGender(row.gender) : null,
    bodyweight: row.bodyweight ?? null,
    bodyweightUnit: row.bodyweight_unit || 'kg',
    unit: row.unit === 'lbs' ? 'lbs' : 'kg',
    targetWeight: row.target_weight ?? null,
    effortScale: row.effort_scale_off ? 'off' : normalizeEffortScale(row.effort_scale),
    language: normalizeLanguage(row.language),
    questionnaire: parseJson(row.questionnaire, null),
    questionnaireUpdatedAt: row.questionnaire_updated_at ?? null,
    schedule: parseJson(row.schedule, null),
    timerSound: normalizeTimerSound(row.timer_sound === 'off' ? 'beep' : (row.timer_sound ?? 'beep')),
    // Legacy rows predate timer_sound_on: a stored 'off' sound means play-off.
    timerPlaySound: row.timer_sound_on === null || row.timer_sound_on === undefined
      ? (String(row.timer_sound ?? '').toLowerCase() === 'off' ? 0 : 1)
      : (Number(row.timer_sound_on) !== 0 ? 1 : 0),
    timerVibrate: row.timer_vibrate === null || row.timer_vibrate === undefined ? 1 : (Number(row.timer_vibrate) !== 0 ? 1 : 0),
    timerFlash: row.timer_flash === null || row.timer_flash === undefined ? 0 : (Number(row.timer_flash) !== 0 ? 1 : 0),
    showMuscleBubbles: row.show_muscle_bubbles === null || row.show_muscle_bubbles === undefined ? 1 : (Number(row.show_muscle_bubbles) !== 0 ? 1 : 0),
    memeMode: normalizeMemeMode(row.meme_mode),
    theme: normalizeTheme(row.theme),
    friendCode: row.friend_code ?? null,
    plan: parsePlan(row.plan),
  }
}

// Sets are stored with canonical RIR + the scale they were logged with, so old
// RIR sets keep displaying as RIR after the user flips to RPE. Expose both
// snake_case (raw D1 row shape) and camelCase for frontend convenience.
function toSet(row) {
  if (!row) return row
  const scale = normalizeEffortScale(row.effort_scale ?? row.effortScale)
  const setScale = scale === 'off' ? 'rir' : scale
  return { ...row, effort_scale: setScale, effortScale: setScale }
}

function toWeighIn(row) {
  return {
    id: row.id,
    weight: row.weight,
    unit: row.unit || 'kg',
    loggedAt: row.logged_at,
  }
}

function toSessionBodyweight(row) {
  return {
    bodyweight: row.bodyweight ?? null,
    bodyweightUnit: row.bodyweight_unit || 'kg',
  }
}

const SELECT_LIST_EXERCISES = `SELECT e.id, e.name, e.name_zh AS name_zh, e.name_es AS name_es, e.name_pinyin AS name_pinyin, e.name_initials AS name_initials,
    e.category, e.target, e.equipment, e.image, e.gif_url,
    e.secondary_muscles, e.instructions, e.instruction_steps, e.difficulty,
    wle.rest_secs AS rest_secs, wle.rest_enabled AS rest_enabled, wle.rir_enabled AS rir_enabled,
    wle.prescribed_sets AS prescribed_sets, wle.prescribed_reps AS prescribed_reps,
    wle.position AS position
  FROM workout_list_exercises wle
  JOIN exercises e ON e.id = wle.exercise_id
  WHERE wle.list_id = ?
  ORDER BY wle.position ASC, wle.added_at ASC`

// The catalog list never needs instruction bodies; selecting them from D1 just
// to drop them in toExerciseSummary wastes several MB per request.
const SELECT_EXERCISE_SUMMARY = `SELECT id, name, name_zh, name_es, name_pinyin, name_initials,
    category, target, equipment, muscle_group, secondary_muscles, image, gif_url, difficulty, user_id
  FROM exercises`

const SELECT_LIST_BY_ID = 'SELECT * FROM workout_lists WHERE id = ? AND user_id = ? AND deleted_at IS NULL'

const SELECT_LIST_BY_NAME_NOCASE =
  'SELECT * FROM workout_lists WHERE user_id = ? AND name = ? COLLATE NOCASE AND deleted_at IS NULL'

const OWNED_SESSION_SQL =
  'SELECT s.* FROM workout_sessions s JOIN workout_lists l ON l.id = s.list_id WHERE s.id = ? AND l.user_id = ?'

async function getOwnedSessionRow(userId, sessionId) {
  return env.DB.prepare(OWNED_SESSION_SQL).bind(sessionId, userId).first()
}

async function getSessionSets(sessionId) {
  const { results: sets } = await env.DB
    .prepare('SELECT * FROM workout_session_sets WHERE session_id = ? ORDER BY exercise_id, set_number')
    .bind(sessionId)
    .all()
  return (sets || []).map(toSet)
}

function toSessionDetail(session, sets) {
  return {
    id: session.id,
    listId: session.list_id,
    listName: session.list_name ?? null,
    startedAt: session.started_at,
    completedAt: session.completed_at,
    ...toSessionBodyweight(session),
    sets,
  }
}

// Latest log entry is the canonical profile bodyweight (ratios/fatigue read
// it). Re-resolve it after any log/delete (null when the log is empty).
async function syncCanonicalBodyweight(userId) {
  const latest = await env.DB
    .prepare('SELECT * FROM bodyweight_log WHERE user_id = ? ORDER BY logged_at DESC LIMIT 1')
    .bind(userId)
    .first()
  if (latest) {
    await env.DB.prepare('UPDATE users SET bodyweight = ?, bodyweight_unit = ? WHERE id = ?').bind(latest.weight, latest.unit, userId).run().catch(() => {})
  } else {
    await env.DB.prepare('UPDATE users SET bodyweight = ? WHERE id = ?').bind(null, userId).run().catch(() => {})
  }
}

function conflictError(existing) {
  const err = new Error(
    existing ? `A workout named "${existing.name}" already exists` : 'Workout name already exists',
  )
  err.code = 'WORKOUT_NAME_CONFLICT'
  err.existing = existing
    ? { id: existing.id, name: existing.name }
    : undefined
  return err
}

// Pull the media row id out of a ".../api/media/<id>" gif_url (uploaded
// custom-exercise GIFs). External/pasted GIF URLs return null.
function extractMediaId(gifUrl) {
  if (typeof gifUrl !== 'string') return null
  const match = gifUrl.match(/\/api\/media\/([a-z0-9-]+)\/?$/i)
  return match ? match[1] : null
}

const db = {
  async getExercises(userId) {
    await this.ensureNameEsColumn()
    const publicRows = `${SELECT_EXERCISE_SUMMARY} WHERE user_id IS NULL`
    const { results } = userId
      ? await env.DB
        .prepare(`${publicRows} OR user_id = ? ORDER BY name ASC`)
        .bind(userId)
        .all()
      : await env.DB.prepare(`${publicRows} ORDER BY name ASC`).all()
    return results.map(toExerciseSummary)
  },

  // Paginated catalog for the flat movement lists (All / target / equipment).
  // The unpaginated getExercises() stays in place: search, sidebar counts,
  // Programs and PK still need the whole compact catalog in one response.
  async listExercisesPage(userId, params = {}) {
    await this.ensureNameEsColumn()
    const limit = Math.min(500, Math.max(1, Number(params.limit) || 48))
    const offset = Math.max(0, Number(params.offset) || 0)
    const where = []
    const bind = []

    if (userId) {
      where.push('(user_id IS NULL OR user_id = ?)')
      bind.push(userId)
    } else {
      where.push('user_id IS NULL')
    }

    for (const field of ['target', 'category']) {
      const value = typeof params[field] === 'string' ? params[field].trim() : ''
      if (value) {
        where.push(`${field} = ?`)
        bind.push(value)
      }
    }

    if (params.custom) {
      where.push('user_id IS NOT NULL')
    } else if (params.equipment) {
      if (params.equipment === CUSTOM_EQUIPMENT_KEY) {
        where.push('user_id IS NOT NULL')
      } else {
        const raws = equipmentGroupRawValues(params.equipment)
        if (raws === null) {
          // "other" is the complement of every raw value that belongs to a
          // different group (the merge-map entries pointing at "other" stay).
          // Blank equipment canonicalizes to "body weight", so exclude it too.
          const known = knownNonOtherEquipmentRawValues()
          where.push(
            `equipment IS NOT NULL AND TRIM(equipment) <> '' AND COALESCE(LOWER(TRIM(equipment)), '') NOT IN (${known.map(() => '?').join(', ')})`,
          )
          bind.push(...known)
        } else if (raws.length) {
          const placeholders = raws.map(() => '?').join(', ')
          const nullGuard = raws.includes('body weight') ? " OR equipment IS NULL OR TRIM(equipment) = ''" : ''
          where.push(`(LOWER(TRIM(equipment)) IN (${placeholders})${nullGuard})`)
          bind.push(...raws)
        } else {
          // Unknown canonical key: match nothing rather than everything.
          where.push('0 = 1')
        }
      }
    }

    if (params.difficulty != null && params.difficulty !== '') {
      const difficulty = Number(params.difficulty)
      if (Number.isFinite(difficulty)) {
        where.push('COALESCE(difficulty, 1) = ?')
        bind.push(difficulty)
      }
    }

    const nameExpr = params.lang === 'es'
      ? 'COALESCE(name_es, name)'
      : params.lang === 'zh'
        ? "COALESCE(NULLIF(name_pinyin, ''), NULLIF(name_zh, ''), name)"
        : 'name'
    // Match the client's alphaCompare(): names starting with a digit last.
    const alphaOrder = `CASE WHEN ${nameExpr} GLOB '[0-9]*' THEN 1 ELSE 0 END, ${nameExpr} COLLATE NOCASE ASC`
    const orderBy = params.sort === 'difficulty'
      ? `COALESCE(difficulty, 1) ASC, ${alphaOrder}, id ASC`
      : params.sort === 'alpha'
        ? `${alphaOrder}, id ASC`
        // `id` breaks name ties so adjacent pages never overlap or skip rows.
        : 'name ASC, id ASC'

    const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : ''
    const { results } = await env.DB
      .prepare(`${SELECT_EXERCISE_SUMMARY}${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
      .bind(...bind, limit, offset)
      .all()
    const countRow = await env.DB
      .prepare(`SELECT COUNT(*) AS total FROM exercises${whereSql}`)
      .bind(...bind)
      .first()
    const total = Number(countRow?.total || 0)
    return {
      items: (results || []).map(toExerciseSummary),
      total,
      limit,
      offset,
      hasMore: offset + (results || []).length < total,
    }
  },

  async getExercise(id, userId) {
    await this.ensureNameEsColumn()
    const row = await env.DB.prepare('SELECT * FROM exercises WHERE id = ?').bind(id).first()
    if (!row) return null
    // Custom exercises are private to their owner; library rows (user_id NULL) are public.
    if (row.user_id && row.user_id !== userId) return null
    return toExercise(row)
  },

  async createExercise(userId, { name, category, target, equipment, gifUrl, instructionSteps, instructions, instructionsLang }) {
    const trimmed = {
      name: typeof name === 'string' ? name.trim() : '',
      category: typeof category === 'string' ? category.trim() : '',
      target: typeof target === 'string' ? target.trim() : '',
      equipment: typeof equipment === 'string' && equipment.trim() ? equipment.trim() : 'body weight',
      gifUrl: typeof gifUrl === 'string' ? gifUrl.trim() : '',
    }
    if (!trimmed.name || !trimmed.category || !trimmed.target) {
      throw new Error('name, category, and target are required')
    }
    // Instructions join the same per-language map shape updateExercise writes
    // ({ en: "...", zh: "..." }). The step list lives in instruction_steps with
    // the same shape ({ en: [ ... ] }); a newline-joined copy of the steps is
    // also stored in instructions so views that only read prose still work.
    const steps = Array.isArray(instructionSteps)
      ? instructionSteps.filter((s) => typeof s === 'string' && s.trim())
      : []
    const instrText = typeof instructions === 'string' ? instructions.trim() : ''
    const fallbackText = steps.join('\n')
    const text = instrText || fallbackText
    const instrLang = ['zh', 'es'].includes(instructionsLang) ? instructionsLang : 'en'
    const instructionsJson = text ? JSON.stringify({ [instrLang]: text }) : '{}'
    const stepsJson = steps.length ? JSON.stringify({ [instrLang]: steps }) : '{}'
    const id = `custom-${crypto.randomUUID()}`
    await env.DB
      .prepare(
        `INSERT INTO exercises
          (id, name, category, target, equipment, user_id, gif_url, secondary_muscles, instructions, instruction_steps, difficulty)
          VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, 2)`,
      )
      .bind(id, trimmed.name, trimmed.category, trimmed.target, trimmed.equipment, userId, trimmed.gifUrl || null, instructionsJson, stepsJson)
      .run()
    return this.getExercise(id, userId)
  },

  async updateExercise(userId, id, { name, instructions, instructionsLang }) {
    const row = await env.DB
      .prepare('SELECT * FROM exercises WHERE id = ? AND user_id = ?')
      .bind(id, userId)
      .first()
    if (!row) return null
    const updates = []
    const values = []
    if (name !== undefined) {
      const trimmed = typeof name === 'string' ? name.trim() : ''
      if (!trimmed) throw new Error('name is required')
      updates.push('name = ?')
      values.push(trimmed)
    }
    if (instructions !== undefined) {
      const text = typeof instructions === 'string' ? instructions.trim() : ''
      // Merge into the existing language map so editing one language never
      // wipes the others (library rows carry 10 languages; custom rows en).
      const prev = parseJson(row.instructions, {})
      const merged = prev && typeof prev === 'object' ? prev : {}
      const lang = ['zh', 'es'].includes(instructionsLang) ? instructionsLang : 'en'
      if (text) merged[lang] = text
      else delete merged[lang]
      updates.push('instructions = ?')
      values.push(JSON.stringify(merged))
    }
    if (updates.length === 0) return toExercise(row)
    values.push(id, userId)
    await env.DB
      .prepare(`UPDATE exercises SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`)
      .bind(...values)
      .run()
    return this.getExercise(id, userId)
  },

  async deleteExercise(userId, id) {
    const row = await env.DB
      .prepare('SELECT id, gif_url FROM exercises WHERE id = ? AND user_id = ?')
      .bind(id, userId)
      .first()
    if (!row) return false
    // Join rows in lists and logged sets cascade via foreign keys.
    const result = await env.DB
      .prepare('DELETE FROM exercises WHERE id = ? AND user_id = ?')
      .bind(id, userId)
      .run()
    await this.deleteGifMedia(userId, row.gif_url)
    return result.meta.changes > 0
  },

  // Best-effort cleanup of the uploaded GIF behind a custom exercise's
  // /api/media/<id> gif_url (called from deleteExercise). Skips when another
  // exercise still references the same URL (a user can paste one custom's
  // upload URL into another), and never touches another user's media row.
  // Catches so a missing exercise_media table never blocks the exercise
  // delete — orphans are reclaimed by deleteUser/resetDemoData.
  async deleteGifMedia(userId, gifUrl) {
    const mediaId = extractMediaId(gifUrl)
    if (!mediaId) return
    try {
      const refs = await env.DB
        .prepare('SELECT COUNT(*) AS refs FROM exercises WHERE gif_url = ?')
        .bind(gifUrl)
        .first()
      if ((refs?.refs ?? 0) > 0) return
      await env.DB
        .prepare('DELETE FROM exercise_media WHERE id = ? AND user_id = ?')
        .bind(mediaId, userId)
        .run()
    } catch {
      // Table may not exist — never block the delete.
    }
  },

  // --- Exercise media (uploaded custom-exercise GIFs, base64 in D1) ---

  async createMedia(userId, contentType, dataBase64) {
    const id = `media-${crypto.randomUUID()}`
    await env.DB
      .prepare(
        'INSERT INTO exercise_media (id, user_id, content_type, data, created_at) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(id, userId, contentType, dataBase64, new Date().toISOString())
      .run()
    return this.getMedia(id)
  },

  async getMedia(id) {
    return env.DB
      .prepare('SELECT * FROM exercise_media WHERE id = ?')
      .bind(id)
      .first()
      ?? null
  },

  async deleteMedia(id, userId) {
    const result = await env.DB
      .prepare('DELETE FROM exercise_media WHERE id = ? AND user_id = ?')
      .bind(id, userId)
      .run()
    return result.meta.changes > 0
  },

  // --- Users ---

  async createUser(email, passwordHash, gender = null, name = null, language = null, questionnaire = null, bodyweight = null, bodyweightUnit = 'kg', memeMode = 'off') {
    const id = crypto.randomUUID()
    const createdAt = new Date().toISOString()
    const cleanGender = normalizeGender(gender)
    const cleanName = normalizeDisplayName(name)
    const cleanLanguage = normalizeLanguage(language)
    const cleanMemeMode = normalizeMemeMode(memeMode)
    // Older D1 files predate these columns; add them before the insert.
    await this.ensureMemeModeColumn()
    await this.ensureFriendsSchema()
    // Assign at creation time: the schema backfill runs once per isolate, so
    // accounts created after the first request would otherwise have no code.
    const friendCode = this.newFriendCode()
    // Expected to be pre-normalized by the signup route; store as JSON like
    // the retake endpoint does. Null = signup without survey answers.
    const questionnaireJson = questionnaire == null ? null : JSON.stringify(questionnaire)
    const insert = () => env.DB
      .prepare('INSERT INTO users (id, email, password_hash, created_at, gender, name, language, bodyweight, bodyweight_unit, questionnaire, questionnaire_updated_at, meme_mode, friend_code) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, email, passwordHash, createdAt, cleanGender, cleanName, cleanLanguage, bodyweight, bodyweightUnit, questionnaireJson, questionnaireJson ? createdAt : null, cleanMemeMode, friendCode)
      .run()
    await insert()
    return this.getUserById(id)
  },

  async getUserById(id) {
    await this.ensureFriendsSchema()
    try {
      await this.ensureEffortScaleOff()
    } catch (err) {
      console.error('ensureEffortScaleOff failed', err)
    }
    const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first()
    return row ? toUser(row) : null
  },

  async getUserByEmail(email) {
    await this.ensureFriendsSchema()
    const row = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first()
    return row ? { ...toUser(row), passwordHash: row.password_hash } : null
  },

  // --- Friends (QR / email invites) ---

  newFriendCode() {
    return `fp-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
  },

  async getUserByFriendCode(code) {
    await this.ensureFriendsSchema()
    const clean = typeof code === 'string' ? code.trim().toLowerCase() : ''
    if (!clean) return null
    const row = await env.DB.prepare('SELECT * FROM users WHERE lower(friend_code) = ?').bind(clean).first()
    return row ? toUser(row) : null
  },

  // One row per pair. The other user's public profile is joined in JS so this
  // works on databases whose FK enforcement is off (same pattern as sessions).
  async listFriendships(userId) {
    await this.ensureFriendsSchema()
    const { results } = await env.DB
      .prepare('SELECT * FROM friendships WHERE requester_id = ? OR addressee_id = ? ORDER BY updated_at DESC LIMIT 200')
      .bind(userId, userId)
      .all()
    const rows = results || []
    const otherIds = [...new Set(rows.map((r) => (r.requester_id === userId ? r.addressee_id : r.requester_id)))]
    const users = await Promise.all(otherIds.map((id) => this.getUserById(id)))
    const byId = new Map(users.filter(Boolean).map((u) => [u.id, u]))
    const items = rows
      .map((row) => {
        const otherId = row.requester_id === userId ? row.addressee_id : row.requester_id
        const u = byId.get(otherId)
        if (!u) return null
        return {
          id: row.id,
          status: row.status,
          direction: row.requester_id === userId ? 'outgoing' : 'incoming',
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          user: {
            id: u.id,
            name: u.name || u.email,
            email: u.email,
            gender: normalizeGender(u.gender) ?? null,
            friendCode: u.friendCode || null,
          },
        }
      })
      .filter(Boolean)
    return {
      friends: items.filter((i) => i.status === 'accepted'),
      incoming: items.filter((i) => i.status === 'pending' && i.direction === 'incoming'),
      outgoing: items.filter((i) => i.status === 'pending' && i.direction === 'outgoing'),
    }
  },

  async createFriendRequest(userId, targetId) {
    await this.ensureFriendsSchema()
    if (!targetId || targetId === userId) throw friendError('FRIEND_SELF', 'You cannot add yourself')
    const target = await this.getUserById(targetId)
    if (!target) throw friendError('FRIEND_NOT_FOUND', 'User not found')
    const existing = await env.DB
      .prepare('SELECT id FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)')
      .bind(userId, targetId, targetId, userId)
      .first()
    if (existing) throw friendError('FRIEND_EXISTS', 'Friend request already exists')
    const now = new Date().toISOString()
    await env.DB
      .prepare('INSERT INTO friendships (id, requester_id, addressee_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(`friend-${crypto.randomUUID()}`, userId, targetId, 'pending', now, now)
      .run()
    return this.listFriendships(userId)
  },

  async respondFriendRequest(userId, requestId, accept) {
    await this.ensureFriendsSchema()
    const row = await env.DB.prepare('SELECT * FROM friendships WHERE id = ?').bind(requestId).first()
    if (!row || row.status !== 'pending' || row.addressee_id !== userId) return null
    if (accept) {
      await env.DB.prepare("UPDATE friendships SET status = 'accepted', updated_at = ? WHERE id = ?")
        .bind(new Date().toISOString(), requestId).run()
    } else {
      await env.DB.prepare('DELETE FROM friendships WHERE id = ?').bind(requestId).run()
    }
    return this.listFriendships(userId)
  },

  async cancelFriendRequest(userId, requestId) {
    await this.ensureFriendsSchema()
    const row = await env.DB.prepare('SELECT * FROM friendships WHERE id = ?').bind(requestId).first()
    if (!row || row.status !== 'pending' || row.requester_id !== userId) return null
    await env.DB.prepare('DELETE FROM friendships WHERE id = ?').bind(requestId).run()
    return this.listFriendships(userId)
  },

  async removeFriend(userId, friendId) {
    await this.ensureFriendsSchema()
    const result = await env.DB
      .prepare("DELETE FROM friendships WHERE id = ? AND status = 'accepted' AND (requester_id = ? OR addressee_id = ?)")
      .bind(friendId, userId, userId)
      .run()
    if (!result.meta.changes) return null
    return this.listFriendships(userId)
  },

  // --- PK matches ---

  async getPkMatch(userId, matchId) {
    await this.ensurePkSchema()
    const match = await env.DB.prepare('SELECT * FROM pk_matches WHERE id = ?').bind(matchId).first()
    if (!match) return null
    const { results: participants } = await env.DB.prepare(SELECT_PK_PARTICIPANTS).bind(matchId).all()
    const promoted = await promotePkWaitingMatch(match, participants || [])
    if (promoted) {
      match.status = 'active'
      match.started_at = promoted.startedAt
      for (const participant of participants) participant.status = 'active'
    }
    const expired = await expirePkWaitingMatch(match, participants || [])
    if (expired) {
      match.status = 'cancelled'
      match.finished_at = expired.finishedAt
      match.result = expired.result
    }
    const self = participants.find((p) => p.user_id === userId)
    const other = participants.find((p) => p.user_id !== userId)
    if (!self || !other) return null
    const { results: proposalRows } = await env.DB
      .prepare(
        `SELECT pp.*, e.name, e.category, e.equipment
           FROM pk_exercise_proposals pp JOIN exercises e ON e.id = pp.exercise_id
          WHERE pp.match_id = ?
          ORDER BY pp.created_at ASC, pp.rowid ASC`,
      )
      .bind(matchId)
      .all()
    const proposals = (proposalRows || []).map(toPkProposal)
    const exercises = proposals
      .filter((p) => p.status === 'approved')
      .map((p) => ({
        id: p.id,
        exerciseId: p.exerciseId,
        name: p.name,
        category: p.category,
        equipment: p.equipment,
        proposedBy: p.proposedBy,
      }))
    const result = parseJson(match.result, null)
    return {
      id: match.id,
      creatorId: match.creator_id,
      status: match.status,
      createdAt: match.created_at,
      startedAt: match.started_at ?? null,
      finishedAt: match.finished_at ?? null,
      winnerId: result?.winnerId ?? null,
      opponent: {
        id: other.user_id,
        name: other.user_name || other.user_email,
        email: other.user_email,
        gender: normalizeGender(other.gender ?? other.user_gender) ?? null,
      },
      self: {
        status: self.status,
        readyAt: self.ready_at ?? null,
        finishedAt: self.finished_at ?? null,
        sessionId: self.session_id ?? null,
      },
      exercises,
      proposals,
      result,
    }
  },

  async listPkMatches(userId) {
    await this.ensurePkSchema()
    const { results } = await env.DB
      .prepare(
        `SELECT m.id FROM pk_matches m
           JOIN pk_participants p ON p.match_id = m.id
          WHERE p.user_id = ?
            AND m.status NOT IN ('cancelled', 'declined')
          ORDER BY m.created_at DESC`,
      )
      .bind(userId)
      .all()
    const matches = await Promise.all((results || []).map((row) => this.getPkMatch(userId, row.id)))
    return matches.filter(Boolean)
  },

  async isAcceptedFriend(userId, otherId) {
    await this.ensureFriendsSchema()
    const row = await env.DB
      .prepare(
        `SELECT id FROM friendships WHERE status = 'accepted'
           AND ((requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?))`,
      )
      .bind(userId, otherId, otherId, userId)
      .first()
    return Boolean(row)
  },

  async createPkMatch(userId, friendId) {
    await this.ensurePkSchema()
    if (!friendId || friendId === userId) {
      throw featureError('PK_BAD_REQUEST', 'Choose a friend to challenge')
    }
    const friend = await this.getUserById(friendId)
    if (!friend) throw featureError('PK_NOT_FOUND', 'Friend not found')
    if (!(await this.isAcceptedFriend(userId, friendId))) {
      throw featureError('PK_FORBIDDEN', 'You can only challenge accepted friends')
    }
    const creator = await this.getUserById(userId)
    const id = `pk-${crypto.randomUUID()}`
    const now = new Date().toISOString()
    await env.DB.batch([
      env.DB.prepare('INSERT INTO pk_matches (id, creator_id, status, created_at) VALUES (?, ?, ?, ?)')
        .bind(id, userId, 'inviting', now),
      env.DB.prepare(
        'INSERT INTO pk_participants (match_id, user_id, role, status, gender) VALUES (?, ?, ?, ?, ?)',
      ).bind(id, userId, 'creator', 'inviting', normalizeGender(creator?.gender)),
      env.DB.prepare(
        'INSERT INTO pk_participants (match_id, user_id, role, status, gender) VALUES (?, ?, ?, ?, ?)',
      ).bind(id, friendId, 'opponent', 'invited', normalizeGender(friend.gender)),
    ])
    return this.getPkMatch(userId, id)
  },

  async respondPkMatch(userId, matchId, accept) {
    await this.ensurePkSchema()
    const { match, other } = await getPkContext(userId, matchId)
    if (match.creator_id === userId) {
      throw featureError('PK_FORBIDDEN', 'Only the invited friend can respond')
    }
    if (match.status !== 'inviting') {
      throw featureError('PK_INVALID_STATE', 'This invitation can no longer be answered')
    }
    if (accept) {
      await env.DB.batch([
        env.DB.prepare("UPDATE pk_matches SET status = 'planning' WHERE id = ?").bind(matchId),
        env.DB.prepare("UPDATE pk_participants SET status = 'planning' WHERE match_id = ?").bind(matchId),
      ])
      return { match: await this.getPkMatch(userId, matchId), deleted: false, otherId: other.user_id }
    }
    // Declining before the match is accepted leaves no history record, so the
    // invitation is removed rather than stored with a terminal status.
    await this.deletePkMatch(matchId)
    return { match: null, deleted: true, otherId: other.user_id }
  },

  // Only the creator may withdraw an invitation, and only before it is answered.
  async cancelPkMatch(userId, matchId) {
    await this.ensurePkSchema()
    const { match, other } = await getPkContext(userId, matchId)
    // Ready phase: either participant may back out. The row keeps a terminal
    // status so the other side learns why its session never started, instead
    // of waiting forever.
    if (match.status === 'waiting') {
      const finishedAt = new Date().toISOString()
      await env.DB.batch([
        env.DB.prepare("UPDATE pk_matches SET status = 'cancelled', finished_at = ?, result = ? WHERE id = ? AND status = 'waiting'")
          .bind(finishedAt, JSON.stringify({ winnerId: null, reason: 'cancelled' }), matchId),
        env.DB.prepare("UPDATE pk_participants SET status = 'cancelled' WHERE match_id = ?").bind(matchId),
      ])
      return { match: await this.getPkMatch(userId, matchId), deleted: false, otherId: other.user_id }
    }
    if (match.creator_id !== userId) {
      throw featureError('PK_FORBIDDEN', 'Only the creator can cancel this invitation')
    }
    if (match.status !== 'inviting') {
      throw featureError('PK_INVALID_STATE', 'This invitation can no longer be cancelled')
    }
    // Cancelling before the match is accepted leaves no history record.
    await this.deletePkMatch(matchId)
    return { match: null, deleted: true, otherId: other.user_id }
  },

  // Removing a finished match from either participant's history. The workout
  // sessions it produced stay in the journal, like a deleted workout list's
  // sessions; only the PK record is dropped.
  async deletePkMatchForUser(userId, matchId) {
    await this.ensurePkSchema()
    const match = await env.DB
      .prepare('SELECT id, status FROM pk_matches WHERE id = ?')
      .bind(matchId)
      .first()
    if (!match || match.status !== 'finished') return null
    const { results: participants } = await env.DB
      .prepare('SELECT user_id FROM pk_participants WHERE match_id = ?')
      .bind(matchId)
      .all()
    const ids = (participants || []).map((row) => row.user_id)
    if (!ids.includes(userId)) return null
    await this.deletePkMatch(matchId)
    return { otherIds: ids.filter((id) => id !== userId) }
  },

  // Child rows first so the delete works with foreign keys enforced.
  async deletePkMatch(matchId) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM pk_exercise_proposals WHERE match_id = ?').bind(matchId),
      env.DB.prepare('DELETE FROM pk_participants WHERE match_id = ?').bind(matchId),
      env.DB.prepare('DELETE FROM pk_matches WHERE id = ?').bind(matchId),
    ])
  },

  async proposePkExercise(userId, matchId, exerciseId) {
    await this.ensurePkSchema()
    const { match } = await getPkContext(userId, matchId)
    if (match.status !== 'planning') {
      // Once either side is ready its session is already created from the
      // approved list, so the exercise set must stay frozen.
      throw featureError('PK_INVALID_STATE', 'Exercises can only be proposed while planning')
    }
    if (!exerciseId || typeof exerciseId !== 'string') {
      throw featureError('PK_BAD_REQUEST', 'exerciseId is required')
    }
    const exercise = await env.DB
      .prepare('SELECT id FROM exercises WHERE id = ? AND (user_id IS NULL OR user_id = ?)')
      .bind(exerciseId, userId)
      .first()
    if (!exercise) throw featureError('PK_NOT_FOUND', 'Exercise not found')
    const pending = await env.DB
      .prepare("SELECT id FROM pk_exercise_proposals WHERE match_id = ? AND exercise_id = ? AND proposed_by = ? AND status = 'pending'")
      .bind(matchId, exerciseId, userId)
      .first()
    if (pending) throw featureError('PK_CONFLICT', 'That exercise is already proposed')
    await env.DB
      .prepare(
        `INSERT INTO pk_exercise_proposals (id, match_id, exercise_id, proposed_by, status, created_at)
         VALUES (?, ?, ?, ?, 'pending', ?)`,
      )
      .bind(`proposal-${crypto.randomUUID()}`, matchId, exerciseId, userId, new Date().toISOString())
      .run()
    return this.getPkMatch(userId, matchId)
  },

  async respondPkExercise(userId, matchId, proposalId, approve) {
    await this.ensurePkSchema()
    const { match } = await getPkContext(userId, matchId)
    if (match.status !== 'planning') {
      throw featureError('PK_INVALID_STATE', 'Proposals can only be answered while planning')
    }
    const proposal = await env.DB
      .prepare('SELECT * FROM pk_exercise_proposals WHERE id = ? AND match_id = ?')
      .bind(proposalId, matchId)
      .first()
    if (!proposal) throw featureError('PK_NOT_FOUND', 'Exercise proposal not found')
    if (proposal.proposed_by === userId) {
      throw featureError('PK_FORBIDDEN', 'Only the opponent can approve an exercise')
    }
    if (proposal.status !== 'pending') {
      throw featureError('PK_INVALID_STATE', 'This proposal was already answered')
    }
    await env.DB
      .prepare('UPDATE pk_exercise_proposals SET status = ?, responded_at = ? WHERE id = ?')
      .bind(approve ? 'approved' : 'rejected', new Date().toISOString(), proposalId)
      .run()
    return this.getPkMatch(userId, matchId)
  },

  // Creates the caller's own PK workout list + session. Called on every ready
  // click (idempotently) so each client can enter its session immediately.
  // The list is PK-private: sessions score from it, but it stays out of My Workouts.
  async createPkSession(userId, matchId, exerciseIds, opponentName) {
    // The list is what the journal/session header shows, so name it after the
    // opponent instead of a random suffix. Lists are unique per user, and an
    // earlier match with the same friend already left one behind, so repeats
    // take the next counter instead of failing the ready request.
    const base = `PK with ${opponentName || 'opponent'}`
    let name = base
    let suffix = 1
    while (await this.findWorkoutListByNameInsensitive(userId, name)) {
      suffix += 1
      name = `${base} #${suffix}`
      if (suffix >= 99) break
    }
    const list = await this.createWorkoutList(userId, name, null, exerciseIds.map((exerciseId) => ({ exerciseId })), true)
    const session = await this.createSession(userId, list.id)
    return { list, session }
  },

  async readyPkMatch(userId, matchId) {
    await this.ensurePkSchema()
    const { match, self, other } = await getPkContext(userId, matchId)
    // `active` is included so a joining/reconnecting client can re-fetch its
    // own session from the same authoritative start instead of creating one.
    if (!['planning', 'waiting', 'active'].includes(match.status)) {
      throw featureError('PK_INVALID_STATE', 'This match is not in the planning phase')
    }
    const existingSession = self.session_id ? await this.getOwnedSession(userId, self.session_id) : null
    if (self.ready_at && existingSession) {
      return {
        match: await this.getPkMatch(userId, matchId),
        session: existingSession,
        list: await this.getWorkoutList(userId, existingSession.listId),
      }
    }
    // Once active, the start stamp is final: never create or realign a
    // session here, or a reconnect would reset the shared timer.
    if (match.status === 'active') {
      throw featureError('PK_INVALID_STATE', 'This match has already started')
    }
    const { results: approvedRows } = await env.DB
      .prepare("SELECT exercise_id FROM pk_exercise_proposals WHERE match_id = ? AND status = 'approved' ORDER BY created_at ASC, rowid ASC")
      .bind(matchId)
      .all()
    const exerciseIds = (approvedRows || []).map((row) => row.exercise_id)
    if (exerciseIds.length === 0) {
      throw featureError('PK_BAD_REQUEST', 'Approve at least one exercise before ready')
    }
    const { list, session } = await this.createPkSession(
      userId,
      matchId,
      exerciseIds,
      other.user_name || other.user_email,
    )
    const now = new Date().toISOString()
    const bothReady = Boolean(other.ready_at)
    const statements = [
      env.DB
        .prepare('UPDATE pk_participants SET status = ?, ready_at = ?, session_id = ? WHERE match_id = ? AND user_id = ?')
        .bind(bothReady ? 'active' : 'ready', now, session.id, matchId, userId),
    ]
    if (bothReady) {
      statements.push(
        env.DB.prepare("UPDATE pk_participants SET status = 'active' WHERE match_id = ? AND user_id = ?")
          .bind(matchId, other.user_id),
        env.DB.prepare("UPDATE pk_matches SET status = 'active', started_at = ? WHERE id = ?")
          .bind(now, matchId),
        // Both sessions get the match's single authoritative start stamp, so
        // the first player's session does not start counting while it waits.
        env.DB.prepare('UPDATE workout_sessions SET started_at = ? WHERE id = ?').bind(now, session.id),
      )
      if (other.session_id) {
        statements.push(
          env.DB.prepare('UPDATE workout_sessions SET started_at = ? WHERE id = ?')
            .bind(now, other.session_id),
        )
      }
    } else {
      statements.push(env.DB.prepare("UPDATE pk_matches SET status = 'waiting' WHERE id = ?").bind(matchId))
    }
    await env.DB.batch(statements)
    const finalMatch = await this.getPkMatch(userId, matchId)
    return {
      match: finalMatch,
      // Re-read once the match is live so the session carries the shared start.
      session: finalMatch.status === 'active'
        ? await this.getOwnedSession(userId, session.id)
        : session,
      list,
    }
  },

  async finishPkMatch(userId, matchId, sessionId) {
    await this.ensurePkSchema()
    const { match, self } = await getPkContext(userId, matchId)
    if (!['active', 'finished'].includes(match.status)) {
      throw featureError('PK_INVALID_STATE', 'This match is not active')
    }
    if (!sessionId || sessionId !== self.session_id) {
      throw featureError('PK_FORBIDDEN', 'That session does not belong to this PK match')
    }
    if (self.finished_at && match.result) return this.getPkMatch(userId, matchId)
    let row = await getOwnedSessionRow(userId, sessionId)
    if (!row) throw featureError('PK_FORBIDDEN', 'Session not found')
    if (!row.completed_at) {
      await this.completeSession(userId, sessionId)
      row = await getOwnedSessionRow(userId, sessionId)
    }
    const finishedAt = row?.completed_at ?? new Date().toISOString()
    await env.DB
      .prepare("UPDATE pk_participants SET status = 'finished', finished_at = ? WHERE match_id = ? AND user_id = ?")
      .bind(finishedAt, matchId, userId)
      .run()
    const { results: participants } = await env.DB.prepare(SELECT_PK_PARTICIPANTS).bind(matchId).all()
    const other = (participants || []).find((p) => p.user_id !== userId)
    if (!other?.finished_at) return this.getPkMatch(userId, matchId)

    const { results: approvedRows } = await env.DB
      .prepare("SELECT exercise_id FROM pk_exercise_proposals WHERE match_id = ? AND status = 'approved'")
      .bind(matchId)
      .all()
    const exerciseIds = [...new Set((approvedRows || []).map((row) => row.exercise_id))]
    const exercises = exerciseIds.length
      ? (await env.DB
        .prepare(`SELECT id, name, category, equipment FROM exercises WHERE id IN (${exerciseIds.map(() => '?').join(', ')})`)
        .bind(...exerciseIds)
        .all()).results || []
      : []
    const sessions = {}
    for (const participant of participants) {
      sessions[participant.user_id] = participant.session_id
        ? await this.getSession(participant.session_id)
        : null
    }
    const result = scorePkMatch({ participants, sessions, exercises })
    const now = new Date().toISOString()
    await env.DB.batch([
      env.DB.prepare("UPDATE pk_matches SET status = 'finished', finished_at = ?, result = ? WHERE id = ?")
        .bind(now, JSON.stringify(result), matchId),
      env.DB.prepare("UPDATE pk_participants SET status = 'finished' WHERE match_id = ?").bind(matchId),
    ])
    return this.getPkMatch(userId, matchId)
  },

  // --- Throw effects ---

  async createThrow(userId, { toUserId, type, count, source, matchId } = {}) {
    await this.ensurePkSchema()
    if (!toUserId || toUserId === userId) {
      throw featureError('PK_BAD_REQUEST', 'Choose a friend to throw at')
    }
    const cleanType = String(type ?? '').trim().toLowerCase()
    if (!THROW_TYPES.includes(cleanType)) {
      throw featureError('PK_BAD_REQUEST', 'type must be egg, tomato, rose, or cabbage')
    }
    const amount = Number(count)
    if (!Number.isInteger(amount) || amount < 1 || amount > 10) {
      throw featureError('PK_BAD_REQUEST', 'count must be an integer from 1 to 10')
    }
    const target = await this.getUserById(toUserId)
    if (!target) throw featureError('PK_NOT_FOUND', 'Friend not found')
    if (!(await this.isAcceptedFriend(userId, toUserId))) {
      throw featureError('PK_FORBIDDEN', 'You can only throw at accepted friends')
    }
    if (matchId) {
      const participant = await env.DB
        .prepare('SELECT user_id FROM pk_participants WHERE match_id = ? AND user_id IN (?, ?)')
        .bind(matchId, userId, toUserId)
        .all()
      if ((participant.results || []).length !== 2) {
        throw featureError('PK_BAD_REQUEST', 'matchId must reference a PK between you and the recipient')
      }
    }
    // Daily quota is temporarily disabled so the throw effects can be tested
    // without UTC day-boundary false positives. Client-side counting handles
    // button disabling; the count range validation above stays authoritative.
    // Every throw spends one redeemed item: nothing leaves the inventory until
    // the points shop has stocked it.
    await this.ensurePointsSchema()
    const spent = await env.DB
      .prepare('UPDATE user_throw_items SET count = count - ? WHERE user_id = ? AND type = ? AND count >= ?')
      .bind(amount, userId, cleanType, amount)
      .run()
    if (!spent.meta?.changes) {
      throw featureError('INSUFFICIENT_ITEMS', `Not enough ${cleanType} — redeem it in the points shop`)
    }
    const from = await this.getUserById(userId)
    const id = `throw-${crypto.randomUUID()}`
    await env.DB
      .prepare(
        `INSERT INTO throws (id, from_user_id, to_user_id, from_name, type, count, source, match_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        userId,
        toUserId,
        from?.name || from?.email || null,
        cleanType,
        amount,
        source == null ? null : String(source).trim().slice(0, 40) || null,
        matchId ? String(matchId) : null,
        new Date().toISOString(),
      )
      .run()
    const row = await env.DB.prepare('SELECT * FROM throws WHERE id = ?').bind(id).first()
    return toThrow(row)
  },

  async listThrowInbox(userId) {
    await this.ensurePkSchema()
    const { results } = await env.DB
      .prepare('SELECT * FROM throws WHERE to_user_id = ? AND played_at IS NULL ORDER BY created_at ASC LIMIT 200')
      .bind(userId)
      .all()
    return (results || []).map(toThrow)
  },

  async markThrowPlayed(userId, throwId) {
    await this.ensurePkSchema()
    const result = await env.DB
      .prepare('UPDATE throws SET played_at = ? WHERE id = ? AND to_user_id = ? AND played_at IS NULL')
      .bind(new Date().toISOString(), throwId, userId)
      .run()
    return result.meta.changes > 0
  },

  // --- Points & shop ---

  // Point tables postdate the original schema; fresh databases carry them via
  // schema.sql, existing ones get them lazily here (same pattern as the PK
  // tables). Never drops or rewrites data.
  async ensurePointsSchema() {
    if (this._pointsSchemaReady) return
    const statements = [
      `CREATE TABLE IF NOT EXISTS point_accounts (
         user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
         balance INTEGER NOT NULL DEFAULT 0,
         last_visit_on TEXT,
         last_session_on TEXT,
         updated_at TEXT NOT NULL
       )`,
      `CREATE TABLE IF NOT EXISTS point_events (
         id TEXT PRIMARY KEY,
         user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         amount INTEGER NOT NULL,
         reason TEXT NOT NULL,
         detail TEXT,
         created_at TEXT NOT NULL
       )`,
      'CREATE INDEX IF NOT EXISTS idx_point_events_user ON point_events (user_id, created_at)',
      `CREATE TABLE IF NOT EXISTS user_throw_items (
         user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         type TEXT NOT NULL,
         count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
         PRIMARY KEY (user_id, type)
       )`,
    ]
    for (const sql of statements) await env.DB.prepare(sql).run()
    this._pointsSchemaReady = true
  },

  async getPointAccount(userId) {
    await this.ensurePointsSchema()
    let row = await env.DB.prepare('SELECT * FROM point_accounts WHERE user_id = ?').bind(userId).first()
    if (!row) {
      await env.DB
        .prepare('INSERT OR IGNORE INTO point_accounts (user_id, balance, updated_at) VALUES (?, 0, ?)')
        .bind(userId, new Date().toISOString())
        .run()
      row = await env.DB.prepare('SELECT * FROM point_accounts WHERE user_id = ?').bind(userId).first()
    }
    return row
  },

  async listThrowItems(userId) {
    await this.ensurePointsSchema()
    const { results } = await env.DB
      .prepare('SELECT type, count FROM user_throw_items WHERE user_id = ?')
      .bind(userId)
      .all()
    const items = Object.fromEntries(THROW_TYPES.map((type) => [type, 0]))
    for (const row of results || []) {
      if (row?.type in items) items[row.type] = Number(row.count) || 0
    }
    return items
  },

  // Balance + inventory for the shop screen. Opening the shop is also a site
  // visit, so the once-a-day visit point is credited here.
  async getPointsState(userId) {
    const account = await this.getPointAccount(userId)
    const today = utcDayKey()
    let balance = Number(account.balance) || 0
    let lastVisit = account.last_visit_on
    if (lastVisit !== today) {
      const now = new Date().toISOString()
      balance += POINTS_VISIT_DAILY
      lastVisit = today
      await env.DB.batch([
        env.DB
          .prepare('UPDATE point_accounts SET balance = ?, last_visit_on = ?, updated_at = ? WHERE user_id = ?')
          .bind(balance, today, now, userId),
        env.DB
          .prepare('INSERT INTO point_events (id, user_id, amount, reason, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(`pts-${crypto.randomUUID()}`, userId, POINTS_VISIT_DAILY, 'visit', today, now),
      ])
    }
    return {
      balance,
      items: await this.listThrowItems(userId),
      costs: SHOP_ITEM_COSTS,
      today: { visitEarned: lastVisit === today, sessionEarned: account.last_session_on === today },
    }
  },

  async redeemShopItem(userId, type) {
    const cleanType = String(type ?? '').trim().toLowerCase()
    const cost = SHOP_ITEM_COSTS[cleanType]
    if (!cost) throw featureError('SHOP_BAD_ITEM', 'Unknown shop item')
    const account = await this.getPointAccount(userId)
    if ((Number(account.balance) || 0) < cost) {
      throw featureError('SHOP_NOT_ENOUGH_POINTS', 'Not enough points for that item')
    }
    const now = new Date().toISOString()
    await env.DB.batch([
      env.DB
        .prepare('UPDATE point_accounts SET balance = balance - ?, updated_at = ? WHERE user_id = ? AND balance >= ?')
        .bind(cost, now, userId, cost),
      env.DB
        .prepare(
          `INSERT INTO user_throw_items (user_id, type, count) VALUES (?, ?, 1)
             ON CONFLICT(user_id, type) DO UPDATE SET count = count + 1`,
        )
        .bind(userId, cleanType),
      env.DB
        .prepare('INSERT INTO point_events (id, user_id, amount, reason, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(`pts-${crypto.randomUUID()}`, userId, -cost, 'redeem', cleanType, now),
    ])
    return { ...(await this.getPointsState(userId)), redeemed: cleanType, spent: cost }
  },

  // Best estimated 1RM per exercise for every earlier finished session.
  async previousBestByExercise(userId, excludeSessionId) {
    const { results } = await env.DB
      .prepare(
        `SELECT s.exercise_id, s.reps, s.weight, s.weight_unit
           FROM workout_session_sets s
           JOIN workout_sessions ws ON ws.id = s.session_id
           JOIN workout_lists l ON l.id = ws.list_id
          WHERE l.user_id = ? AND ws.completed_at IS NOT NULL AND ws.id != ?`,
      )
      .bind(userId, excludeSessionId)
      .all()
    const best = new Map()
    for (const row of results || []) {
      const kg = toKgWeight(row.weight, row.weight_unit)
      if (kg === null) continue
      const est = estimateOneRepMax(kg, row.reps)
      if (est === null) continue
      const key = String(row.exercise_id)
      if (!best.has(key) || est > best.get(key)) best.set(key, est)
    }
    return best
  },

  // +20 for the first finished session of the day and +5 per ranking broken in
  // this session, relative to every session completed before it.
  async awardSessionPoints(userId, sessionId, sets = []) {
    const account = await this.getPointAccount(userId)
    const today = utcDayKey()
    const firstToday = account.last_session_on !== today
    const previousBest = await this.previousBestByExercise(userId, sessionId)
    const bestNow = new Map()
    for (const set of sets || []) {
      const kg = toKgWeight(set.weight, set.weight_unit ?? set.weightUnit)
      if (kg === null) continue
      const est = estimateOneRepMax(kg, set.reps)
      if (est === null) continue
      const key = String(set.exercise_id ?? set.exerciseId ?? '')
      if (!key) continue
      if (!bestNow.has(key) || est > bestNow.get(key)) bestNow.set(key, est)
    }
    let records = 0
    for (const [key, est] of bestNow) {
      const before = previousBest.get(key)
      // A first-ever exercise has no ranking to break.
      if (before > 0 && est > before + 0.01) records += 1
    }
    if (!firstToday && records === 0) return { earned: 0, records: 0, balance: Number(account.balance) || 0 }

    const now = new Date().toISOString()
    const sessionPoints = firstToday ? POINTS_SESSION_DAILY : 0
    const recordPoints = records * POINTS_PER_RECORD
    const earned = sessionPoints + recordPoints
    const balance = (Number(account.balance) || 0) + earned
    const statements = [
      firstToday
        ? env.DB
          .prepare('UPDATE point_accounts SET balance = ?, last_session_on = ?, updated_at = ? WHERE user_id = ?')
          .bind(balance, today, now, userId)
        : env.DB
          .prepare('UPDATE point_accounts SET balance = ?, updated_at = ? WHERE user_id = ?')
          .bind(balance, now, userId),
    ]
    if (sessionPoints > 0) {
      statements.push(
        env.DB
          .prepare('INSERT INTO point_events (id, user_id, amount, reason, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(`pts-${crypto.randomUUID()}`, userId, sessionPoints, 'session', sessionId, now),
      )
    }
    if (recordPoints > 0) {
      statements.push(
        env.DB
          .prepare('INSERT INTO point_events (id, user_id, amount, reason, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(`pts-${crypto.randomUUID()}`, userId, recordPoints, 'record', `${records} in ${sessionId}`, now),
      )
    }
    await env.DB.batch(statements)
    return { earned, records, balance }
  },

  // --- Realtime tickets (websocket access tokens) ---

  async canAccessRealtimeRoom(userId, room) {
    await this.ensurePkSchema()
    if (!REALTIME_ROOM_RE.test(room)) return false
    if (room.startsWith('throw:')) {
      const target = room.slice('throw:'.length)
      return target === userId || this.isAcceptedFriend(userId, target)
    }
    if (room.startsWith('pk-user:')) {
      return room.slice('pk-user:'.length) === userId
    }
    const matchId = room.slice('pk:'.length)
    const row = await env.DB
      .prepare('SELECT user_id FROM pk_participants WHERE match_id = ? AND user_id = ?')
      .bind(matchId, userId)
      .first()
    return Boolean(row)
  },

  async createRealtimeTicket(userId, room) {
    await this.ensurePkSchema()
    if (!REALTIME_ROOM_RE.test(room)) {
      throw featureError('PK_BAD_REQUEST', 'Invalid room')
    }
    if (!(await this.canAccessRealtimeRoom(userId, room))) {
      throw featureError('PK_FORBIDDEN', 'You cannot join that room')
    }
    const ticket = `rt-${crypto.randomUUID()}`
    const now = Date.now()
    const createdAt = new Date(now).toISOString()
    const expiresAt = new Date(now + REALTIME_TICKET_TTL_MS).toISOString()
    await env.DB
      .prepare(
        `INSERT INTO realtime_tickets (id, ticket, user_id, room, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(`ticket-${crypto.randomUUID()}`, ticket, userId, room, createdAt, expiresAt)
      .run()
    return { ticket, room, expiresAt }
  },

  // Single-use: the UPDATE claims the ticket atomically, so concurrent socket
  // upgrades cannot reuse it. Called by the Worker websocket upgrade handler.
  async consumeRealtimeTicket(ticket, room, database = env.DB) {
    if (!ticket || !REALTIME_ROOM_RE.test(room)) return false
    const now = new Date().toISOString()
    const result = await database
      .prepare('UPDATE realtime_tickets SET used_at = ? WHERE ticket = ? AND room = ? AND used_at IS NULL AND expires_at > ?')
      .bind(now, ticket, room, now)
      .run()
    return result.meta.changes > 0
  },

  // --- Monthly report ledger ---

  async hasMonthlyReport(userId, yearMonth) {
    await this.ensureReportLogTable()
    const row = await env.DB
      .prepare('SELECT user_id FROM monthly_report_log WHERE user_id = ? AND year_month = ?')
      .bind(userId, yearMonth)
      .first()
    return Boolean(row)
  },

  async markMonthlyReportSent(userId, yearMonth) {
    await this.ensureReportLogTable()
    await env.DB
      .prepare('INSERT OR IGNORE INTO monthly_report_log (user_id, year_month, sent_at) VALUES (?, ?, ?)')
      .bind(userId, yearMonth, new Date().toISOString())
      .run()
  },

  async listReportUsers() {
    await this.ensureThemeColumn()
    // `theme` drives the email palette; unknown/missing values read as 'dark'.
    const { results } = await env.DB
      .prepare('SELECT id, email, name, language, theme FROM users ORDER BY created_at ASC')
      .all()
    return results || []
  },

  // Session revocation: every JWT carries the version it was issued with.
  // Bumping the user's version invalidates all previously issued tokens.
  async getUserTokenVersion(userId) {
    // Every authenticated request passes through here, so this is the earliest
    // reliable point to repair a users table damaged by the old migration.
    await this.ensureUsersTableIntegrity()
    await this.ensureTokenVersionColumn()
    const row = await env.DB.prepare('SELECT token_version FROM users WHERE id = ?').bind(userId).first()
    return row ? Number(row.token_version ?? 0) : null
  },

  async revokeUserTokens(userId) {
    await this.ensureTokenVersionColumn()
    const result = await env.DB
      .prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?')
      .bind(userId)
      .run()
    return result.meta.changes > 0
  },

  // --- Workout lists ---

  async getWorkoutList(userId, id) {
    await this.ensureListExercisePosition()
    await this.ensureNameEsColumn()
    const list = await env.DB.prepare(SELECT_LIST_BY_ID).bind(id, userId).first()
    if (!list) return null
    const { results: rows } = await env.DB.prepare(SELECT_LIST_EXERCISES).bind(id).all()
    return {
      id: list.id,
      name: list.name,
      userId: list.user_id,
      createdAt: list.created_at,
      exercises: rows.map(toListExercise),
    }
  },

  async listWorkoutLists(userId) {
    await this.ensurePkListColumn()
    const { results: lists } = await env.DB
      .prepare('SELECT * FROM workout_lists WHERE user_id = ? AND deleted_at IS NULL AND is_pk = 0 ORDER BY created_at DESC')
      .bind(userId)
      .all()
    const listsWithExercises = await Promise.all(lists.map((l) => this.getWorkoutList(userId, l.id)))
    return listsWithExercises.filter(Boolean)
  },

  async findWorkoutListByNameInsensitive(userId, name) {
    const trimmed = typeof name === 'string' ? name.trim() : ''
    if (!trimmed) return null
    const row = await env.DB.prepare(SELECT_LIST_BY_NAME_NOCASE).bind(userId, trimmed).first()
    return row || null
  },

  // Clamp rest seconds to the same range updateExerciseSettings validates.
  // Batch preset creation clamps instead of throwing so one bad value never
  // kills a whole generated plan.
  normalizePrescriptionRest(secs) {
    if (secs === null || secs === undefined) return null
    const n = Number(secs)
    if (!Number.isFinite(n)) return null
    return Math.min(1800, Math.max(5, Math.round(n)))
  },

  // Preset prescriptions: optional per-exercise set/rep guidance stored on
  // the list-exercise join row. Unknown/invalid values fall back to null.
  normalizePrescription(prescription) {
    const out = {}
    if (prescription == null) return out
    if (prescription.restSecs !== undefined) {
      out.restSecs = this.normalizePrescriptionRest(prescription.restSecs)
    }
    if (prescription.prescribedSets !== undefined) {
      const n = Number(prescription.prescribedSets)
      out.prescribedSets = Number.isFinite(n) && n > 0 ? Math.min(20, Math.round(n)) : null
    }
    if (prescription.prescribedReps !== undefined) {
      out.prescribedReps =
        typeof prescription.prescribedReps === 'string' && prescription.prescribedReps.trim()
          ? prescription.prescribedReps.trim().slice(0, 20)
          : null
    }
    return out
  },

  async createWorkoutList(userId, name, exerciseId, exercises = null, isPk = false) {
    await this.ensurePkListColumn()
    const trimmed = typeof name === 'string' ? name.trim() : ''
    const existing = await this.findWorkoutListByNameInsensitive(userId, trimmed)
    if (existing) throw conflictError(existing)
    const id = crypto.randomUUID()
    const createdAt = new Date().toISOString()
    const statements = [
      env.DB
        .prepare('INSERT INTO workout_lists (id, name, user_id, created_at, is_pk) VALUES (?, ?, ?, ?, ?)')
        .bind(id, trimmed, userId, createdAt, isPk ? 1 : 0),
    ]
    if (Array.isArray(exercises) && exercises.length > 0) {
      // Preset/plan creation: seed the whole list in one batch. Rows keep
      // their array order (added_at ties broken by rowid).
      const addedAtBase = Date.parse(createdAt)
      for (const [index, entry] of exercises.entries()) {
        if (!entry || typeof entry.exerciseId !== 'string' || !entry.exerciseId) continue
        const rx = this.normalizePrescription(entry)
        statements.push(
          env.DB
            .prepare(
              `INSERT OR IGNORE INTO workout_list_exercises
                (list_id, exercise_id, added_at, rest_secs, rest_enabled, prescribed_sets, prescribed_reps, position)
                VALUES (?, ?, ?, COALESCE(?, 60), 1, ?, ?, ?)`,
            )
            .bind(
              id,
              entry.exerciseId,
              new Date(addedAtBase + index).toISOString(),
              rx.restSecs ?? null,
              rx.prescribedSets ?? null,
              rx.prescribedReps ?? null,
              // Seeded plans need explicit 1-based positions: every row would
              // otherwise default to 0, and the first later append (which uses
              // MAX(position) + 1) would sort ahead of the whole plan.
              index + 1,
            ),
        )
      }
    } else if (exerciseId) {
      statements.push(
        env.DB
          .prepare(
            `INSERT OR IGNORE INTO workout_list_exercises (list_id, exercise_id, added_at, position)
              VALUES (?, ?, ?, ?)`,
          )
          .bind(id, exerciseId, createdAt, 1),
      )
    }
    try {
      await env.DB.batch(statements)
    } catch (err) {
      const raced = await this.findWorkoutListByNameInsensitive(userId, trimmed)
      if (raced) throw conflictError(raced)
      throw err
    }
    return this.getWorkoutList(userId, id)
  },

  async renameWorkoutList(userId, id, newName) {
    const trimmed = typeof newName === 'string' ? newName.trim() : ''
    if (!trimmed) throw new Error('name is required')
    const list = await env.DB.prepare(SELECT_LIST_BY_ID).bind(id, userId).first()
    if (!list) return null
    if (list.name === trimmed) return this.getWorkoutList(userId, id)
    const existing = await env.DB
      .prepare(`${SELECT_LIST_BY_NAME_NOCASE} AND id != ?`)
      .bind(userId, trimmed, id)
      .first()
    if (existing) throw conflictError(existing)
    try {
      await env.DB.prepare('UPDATE workout_lists SET name = ? WHERE id = ?').bind(trimmed, id).run()
    } catch (err) {
      const raced = await env.DB
        .prepare(`${SELECT_LIST_BY_NAME_NOCASE} AND id != ?`)
        .bind(userId, trimmed, id)
        .first()
      if (raced) throw conflictError(raced)
      throw err
    }
    return this.getWorkoutList(userId, id)
  },

  async deleteWorkoutList(userId, id) {
    const list = await env.DB.prepare(SELECT_LIST_BY_ID).bind(id, userId).first()
    if (!list) return false
    // Soft-delete: sessions stay in the DB so the journal keeps its ticks.
    const result = await env.DB
      .prepare('UPDATE workout_lists SET deleted_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), id)
      .run()
    return result.meta.changes > 0
  },

  async addExerciseToList(userId, listId, exerciseId, prescription = null) {
    const list = await env.DB.prepare(SELECT_LIST_BY_ID).bind(listId, userId).first()
    if (!list) return null
    const exercise = await env.DB
      .prepare('SELECT id FROM exercises WHERE id = ? AND (user_id IS NULL OR user_id = ?)')
      .bind(exerciseId, userId)
      .first()
    if (!exercise) return null
    const rx = this.normalizePrescription(prescription)
    await env.DB
      .prepare(
        `INSERT OR IGNORE INTO workout_list_exercises
          (list_id, exercise_id, added_at, rest_secs, rest_enabled, prescribed_sets, prescribed_reps, position)
          VALUES (?, ?, ?, COALESCE(?, 60), 1, ?, ?,
            (SELECT COALESCE(MAX(position), 0) + 1 FROM workout_list_exercises WHERE list_id = ?))`,
      )
      .bind(
        listId,
        exerciseId,
        new Date().toISOString(),
        rx.restSecs ?? null,
        rx.prescribedSets ?? null,
        rx.prescribedReps ?? null,
        listId,
      )
      .run()
    // A preset add onto a row that already exists should still refresh the
    // prescription guidance (INSERT OR IGNORE skips it otherwise).
    if ((rx.prescribedSets != null || rx.prescribedReps != null) && Object.keys(rx).length > 0) {
      await env.DB
        .prepare(
          `UPDATE workout_list_exercises SET prescribed_sets = COALESCE(?, prescribed_sets), prescribed_reps = COALESCE(?, prescribed_reps)
            WHERE list_id = ? AND exercise_id = ?`,
        )
        .bind(rx.prescribedSets ?? null, rx.prescribedReps ?? null, listId, exerciseId)
        .run()
        .catch(() => {})
    }
    return this.getWorkoutList(userId, listId)
  },

  async removeExerciseFromList(userId, listId, exerciseId) {
    const list = await env.DB.prepare(SELECT_LIST_BY_ID).bind(listId, userId).first()
    if (!list) return null
    await env.DB
      .prepare('DELETE FROM workout_list_exercises WHERE list_id = ? AND exercise_id = ?')
      .bind(listId, exerciseId)
      .run()
    return this.getWorkoutList(userId, listId)
  },

  // Rewrites the manual `position` column in one batch so the caller's array
  // order becomes the list order. The payload must describe the list exactly:
  // every current exercise_id, once each, no extras. A partial or padded order
  // would silently drop or duplicate movements, so it is rejected rather than
  // partially applied. Returns the refreshed list on success, null otherwise.
  async reorderListExercises(userId, listId, exerciseIds) {
    if (!Array.isArray(exerciseIds) || exerciseIds.length === 0 || exerciseIds.length > 200) return null
    if (exerciseIds.some((id) => typeof id !== 'string' || !id)) return null
    if (new Set(exerciseIds).size !== exerciseIds.length) return null
    const list = await env.DB.prepare(SELECT_LIST_BY_ID).bind(listId, userId).first()
    if (!list) return null
    const { results: rows } = await env.DB
      .prepare('SELECT exercise_id FROM workout_list_exercises WHERE list_id = ?')
      .bind(listId)
      .all()
    const current = (rows || []).map((r) => r.exercise_id)
    if (current.length !== exerciseIds.length) return null
    const currentSet = new Set(current)
    if (exerciseIds.some((id) => !currentSet.has(id))) return null
    const statements = exerciseIds.map((exerciseId, index) =>
      env.DB
        .prepare('UPDATE workout_list_exercises SET position = ? WHERE list_id = ? AND exercise_id = ?')
        .bind(index + 1, listId, exerciseId),
    )
    try {
      await env.DB.batch(statements)
    } catch {
      return null
    }
    return this.getWorkoutList(userId, listId)
  },

  // RIR effort logging never applies to stretching moves or cardio — mirrors
  // src/lib/effort.js isRirEligible (canonical English fields, both languages).
  rirEligibleExercise(ex) {
    if (!ex) return true
    if (String(ex.category ?? '').trim().toLowerCase() === 'cardio') return false
    if (/\bstretch/i.test(String(ex.name ?? ''))) return false
    return true
  },

  async updateExerciseSettings(userId, listId, exerciseId, { restSecs, restEnabled, rirEnabled, prescribedSets, prescribedReps }) {
    const list = await env.DB.prepare(SELECT_LIST_BY_ID).bind(listId, userId).first()
    if (!list) return null
    const link = await env.DB
      .prepare('SELECT list_id FROM workout_list_exercises WHERE list_id = ? AND exercise_id = ?')
      .bind(listId, exerciseId)
      .first()
    if (!link) return null
    const updates = []
    const values = []
    if (restSecs !== undefined) {
      const n = Number(restSecs)
      if (!Number.isFinite(n) || n < 5 || n > 1800) throw new Error('restSecs must be between 5 and 1800')
      updates.push('rest_secs = ?')
      values.push(Math.round(n))
    }
    if (prescribedSets !== undefined) {
      const n = Number(prescribedSets)
      updates.push('prescribed_sets = ?')
      values.push(Number.isFinite(n) && n > 0 ? Math.min(20, Math.round(n)) : null)
    }
    if (prescribedReps !== undefined) {
      updates.push('prescribed_reps = ?')
      values.push(
        typeof prescribedReps === 'string' && prescribedReps.trim()
          ? prescribedReps.trim().slice(0, 20)
          : null,
      )
    }
    if (restEnabled !== undefined) {
      updates.push('rest_enabled = ?')
      values.push(restEnabled ? 1 : 0)
    }
    if (rirEnabled !== undefined) {
      if (rirEnabled) {
        const ex = await env.DB
          .prepare('SELECT category, name FROM exercises WHERE id = ?')
          .bind(exerciseId)
          .first()
          .catch(() => null)
        if (ex && !this.rirEligibleExercise(ex)) {
          throw new Error('RIR logging does not apply to stretching or cardio exercises')
        }
      }
      updates.push('rir_enabled = ?')
      values.push(rirEnabled ? 1 : 0)
    }
    if (updates.length === 0) return this.getWorkoutList(userId, listId)
    values.push(listId, exerciseId)
    const update = () => env.DB
      .prepare(`UPDATE workout_list_exercises SET ${updates.join(', ')} WHERE list_id = ? AND exercise_id = ?`)
      .bind(...values)
      .run()
    await update()
    return this.getWorkoutList(userId, listId)
  },

  // --- Workout Sessions ---

  async createSession(userId, listId) {
    const list = await env.DB.prepare(SELECT_LIST_BY_ID).bind(listId, userId).first()
    if (!list) return null
    const id = crypto.randomUUID()
    const startedAt = new Date().toISOString()
    const owner = await env.DB.prepare('SELECT bodyweight, bodyweight_unit FROM users WHERE id = ?').bind(userId).first().catch(() => null)
    const bw = owner?.bodyweight ?? null
    const bwUnit = owner?.bodyweight_unit || 'kg'
    const insertFull = () => env.DB
      .prepare('INSERT INTO workout_sessions (id, list_id, list_name, started_at, bodyweight, bodyweight_unit) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, listId, list.name, startedAt, bw, bwUnit)
      .run()
    await insertFull()
    return this.getOwnedSession(userId, id)
  },

  async updateSessionBodyweight(userId, sessionId, bodyweight, bodyweightUnit = 'kg') {
    const session = await getOwnedSessionRow(userId, sessionId)
    if (!session) return null
    const bw = bodyweight === null ? null : Number(bodyweight)
    if (bw !== null && !(bw > 0)) throw new Error('bodyweight must be positive')
    const unit = bodyweightUnit === 'lbs' ? 'lbs' : 'kg'
    const update = () => env.DB.prepare('UPDATE workout_sessions SET bodyweight = ?, bodyweight_unit = ? WHERE id = ?').bind(bw, unit, sessionId).run()
    await update()
    return this.getOwnedSession(userId, sessionId)
  },

  // Lazy migration: `schedule` postdates the original users schema. Older
  // local D1 files get the column on first profile write; fresh databases
  // Adds the manual `position` ordering column to workout_list_exercises and
  // backfills it once. Existing databases predate the column and are not reset,
  // so the ALTER runs lazily on the first list read (same idempotent pattern
  // as ensureScheduleColumn). The backfill only fires while the ALTER actually
  // succeeded — i.e. on the very first migration — so a steady-state read does
  // no extra writes beyond the failing ALTER itself.
  //
  // Backfill keeps the legacy insertion order: rank each row within its own
  // list by (added_at, rowid), which is exactly how SELECT_LIST_EXERCISES used
  // to sort. rowid breaks the millisecond ties that preset/plan seeding creates
  // (added_at = createdAt + index), so generated plans keep their authored
  // sequence. Ranks are 1-based; `addExerciseToList` and `reorderListExercises`
  // also write 1-based positions, so 0 only ever means "not migrated".
  async ensureListExercisePosition() {
    let created = false
    try {
      await env.DB
        .prepare('ALTER TABLE workout_list_exercises ADD COLUMN position INTEGER NOT NULL DEFAULT 0')
        .run()
      created = true
    } catch {
      // Column already exists — nothing to migrate.
    }
    if (!created) return
    await env.DB
      .prepare(
        `UPDATE workout_list_exercises SET position = (
           SELECT COUNT(*) FROM workout_list_exercises prev
             WHERE prev.list_id = workout_list_exercises.list_id
               AND (prev.added_at < workout_list_exercises.added_at
                 OR (prev.added_at = workout_list_exercises.added_at AND prev.rowid <= workout_list_exercises.rowid))
         )`,
      )
      .run()
      .catch(() => {})
  },

  // create it via schema.sql. Never fails the request if the ALTER races.
  async ensureScheduleColumn() {
    await env.DB
      .prepare('ALTER TABLE users ADD COLUMN schedule TEXT')
      .run()
      .catch(() => {})
  },

  // General (non-bodyweight) weight unit preference. Keeps bodyweight_unit
  // independent for bodyweight/target/weigh-ins.
  async ensureUnitColumn() {
    await env.DB
      .prepare("ALTER TABLE users ADD COLUMN unit TEXT NOT NULL DEFAULT 'kg'")
      .run()
      .catch(() => {})
  },

  async ensureShowMuscleBubblesColumn() {
    await env.DB
      .prepare('ALTER TABLE users ADD COLUMN show_muscle_bubbles INTEGER NOT NULL DEFAULT 1')
      .run()
      .catch(() => {})
  },

  // Meme-mode preference postdates the original users schema. Existing local
  // D1 files get the column on the first write (reads default to 'off').
  async ensureMemeModeColumn() {
    await env.DB
      .prepare("ALTER TABLE users ADD COLUMN meme_mode TEXT NOT NULL DEFAULT 'off'")
      .run()
      .catch(() => {})
  },

  // Chosen UI theme, stored so the monthly report email can be rendered in the
  // same palette. Older D1 files get the column on first write; reads fall back
  // to 'dark'.
  async ensureThemeColumn() {
    await env.DB
      .prepare("ALTER TABLE users ADD COLUMN theme TEXT NOT NULL DEFAULT 'dark'")
      .run()
      .catch(() => {})
  },

  // Older local D1 files were damaged by the previous effort-scale migration:
  // it renamed `users` to `users_old_effort_scale`, and SQLite 3.25+ rewrote
  // every child-table foreign key to the temporary name. Dropping the old
  // table left those references dangling, so the next INSERT failed with
  // "no such table: main.users_old_effort_scale".
  //
  // Renaming `users` away and back again makes SQLite rewrite those dangling
  // references to `users`; the data itself never moves. Runs once per isolate
  // and is also reachable from getUserTokenVersion(), so the repair happens
  // before any authenticated write.
  async ensureUsersTableIntegrity() {
    if (this._usersTableIntegrityReady) return
    if (this._usersTableIntegrityPromise) return this._usersTableIntegrityPromise
    this._usersTableIntegrityPromise = (async () => {
      const broken = await env.DB
        .prepare("SELECT count(*) AS n FROM sqlite_master WHERE sql LIKE '%users_old_effort_scale%'")
        .first()
        .catch(() => null)
      if (Number(broken?.n || 0) === 0) {
        this._usersTableIntegrityReady = true
        return
      }
      const users = await env.DB
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'")
        .first()
        .catch(() => null)
      const leftover = await env.DB
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users_old_effort_scale'")
        .first()
        .catch(() => null)
      if (leftover?.name && !users?.name) {
        await env.DB.prepare('ALTER TABLE users_old_effort_scale RENAME TO users').run()
      } else if (leftover?.name) {
        // Both tables exist. Dropping the leftover could cascade-delete child
        // rows, and renaming either table would rewrite the child references
        // again, so leave the pair untouched: children point at a real table
        // either way, and the app uses `users`.
        console.warn('[db] users_old_effort_scale left in place (users also exists)')
      } else {
        // The round-trip is what fixes the child-table references.
        await env.DB.prepare('ALTER TABLE users RENAME TO users_old_effort_scale').run()
        await env.DB.prepare('ALTER TABLE users_old_effort_scale RENAME TO users').run()
      }
      await env.DB
        .prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_friend_code ON users (friend_code)')
        .run()
        .catch(() => {})
      console.warn('[db] repaired dangling users_old_effort_scale foreign keys')
      this._usersTableIntegrityReady = true
    })().catch((err) => {
      // A failed repair must not take down authentication; the next isolate
      // retries because the ready flag is only set on success.
      console.error('ensureUsersTableIntegrity failed', err)
    }).finally(() => {
      this._usersTableIntegrityPromise = null
    })
    return this._usersTableIntegrityPromise
  },

  // effort_scale gained 'off' as a user preference. Old SQLite/D1 files have a
  // CHECK constraint that only allows ('rir','rpe').
  //
  // The obvious fix — rebuild `users` and drop the old table — is not safe:
  // D1 always enforces foreign keys (PRAGMA foreign_keys cannot be turned
  // off), and every child table references users ON DELETE CASCADE. Dropping
  // the parent would silently delete workouts, sessions, lists, tickets, and
  // friendships. Instead, keep the old constraint and record "off" in an
  // extra column. New databases have 'off' in the CHECK and never need it.
  async ensureEffortScaleOff() {
    if (this._effortScaleOffReady) return
    await this.ensureUsersTableIntegrity()
    const row = await env.DB
      .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'")
      .first()
      .catch(() => null)
    const sql = String(row?.sql || '')
    const allowsOff = /effort_scale\s+IN\s*\([^)]*['"]off['"]/i.test(sql)
    if (!sql || allowsOff) {
      this._effortScaleOffReady = true
      return
    }
    if (!/effort_scale/i.test(sql)) {
      this._effortScaleOffReady = true
      return
    }

    // A previous (destructive) migration attempt may have left a copy behind.
    // Nothing references `users_rebuilt`, so dropping it is always safe.
    await env.DB.prepare('DROP TABLE IF EXISTS users_rebuilt').run().catch(() => {})

    const info = await env.DB.prepare('PRAGMA table_info(users)').all().catch(() => ({ results: [] }))
    const hasFlag = (info.results || []).some((c) => c.name === 'effort_scale_off')
    if (!hasFlag) {
      try {
        await env.DB
          .prepare('ALTER TABLE users ADD COLUMN effort_scale_off INTEGER NOT NULL DEFAULT 0')
          .run()
      } catch (err) {
        // Another isolate may have added it between the check and the ALTER.
        if (!/duplicate column/i.test(String(err?.message || ''))) throw err
      }
    }

    this._effortScaleOffColumn = true
    this._effortScaleOffReady = true
  },

  // friend_code / friendships / monthly_report_log postdate the original
  // schema. Existing local D1 files get them lazily on the first user read;
  // fresh databases already carry them via schema.sql. Codes are backfilled
  // once per isolate so old accounts can share QR invites too.
  async ensureFriendsSchema() {
    if (this._friendsSchemaReady) return
    const { results } = await env.DB.prepare('PRAGMA table_info(users)').all()
    if (!results.some((c) => c.name === 'friend_code')) {
      // Concurrent first requests may race the ALTER; a duplicate-column
      // failure is harmless, so never fail the request over it.
      await env.DB.prepare('ALTER TABLE users ADD COLUMN friend_code TEXT').run().catch(() => {})
    }
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS friendships (
         id TEXT PRIMARY KEY,
         requester_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         addressee_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
         created_at TEXT NOT NULL,
         updated_at TEXT NOT NULL,
         UNIQUE (requester_id, addressee_id)
       )`,
    ).run()
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON friendships (addressee_id)').run()
    const { results: missing } = await env.DB
      .prepare('SELECT id FROM users WHERE friend_code IS NULL OR friend_code = ?')
      .bind('')
      .all()
    for (const row of missing || []) {
      await env.DB.prepare('UPDATE users SET friend_code = ? WHERE id = ?')
        .bind(this.newFriendCode(), row.id).run()
    }
    await env.DB.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_friend_code ON users (friend_code)').run().catch(() => {})
    this._friendsSchemaReady = true
  },

  async ensureReportLogTable() {
    if (this._reportLogReady) return
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS monthly_report_log (
         user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         year_month TEXT NOT NULL,
         sent_at TEXT NOT NULL,
         PRIMARY KEY (user_id, year_month)
       )`,
    ).run()
    this._reportLogReady = true
  },

  // workout_lists.is_pk postdates the original schema; list reads and writes
  // need it before any PK request runs, so they ensure it on their own.
  async ensurePkListColumn() {
    if (this._pkListColumnReady) return
    const { results } = await env.DB.prepare('PRAGMA table_info(workout_lists)').all()
    if (!(results || []).some((column) => column.name === 'is_pk')) {
      await env.DB
        .prepare('ALTER TABLE workout_lists ADD COLUMN is_pk INTEGER NOT NULL DEFAULT 0')
        .run()
        .catch((err) => {
          // Another isolate may have added it between the check and the ALTER.
          if (!/duplicate column/i.test(String(err?.message || ''))) throw err
        })
    }
    // Lists already used by a PK session predate the flag; hide them too. The
    // PK tables may not exist yet on a first visit, in which case there is
    // nothing to mark.
    await env.DB
      .prepare(
        `UPDATE workout_lists SET is_pk = 1
          WHERE is_pk = 0 AND id IN (
            SELECT s.list_id FROM workout_sessions s
            JOIN pk_participants p ON p.session_id = s.id
          )`,
      )
      .run()
      .catch(() => {})
    this._pkListColumnReady = true
  },

  // PK / throw / ticket tables postdate the original schema. Fresh databases
  // carry them via schema.sql; existing ones get them lazily here. Never drops
  // or rewrites existing tables, so this is safe on every request.
  async ensurePkSchema() {
    if (this._pkSchemaReady) return
    const statements = [
      `CREATE TABLE IF NOT EXISTS pk_matches (
         id TEXT PRIMARY KEY,
         creator_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         status TEXT NOT NULL CHECK (status IN ('inviting', 'planning', 'waiting', 'active', 'finished', 'declined', 'cancelled')),
         result TEXT,
         created_at TEXT NOT NULL,
         started_at TEXT,
         finished_at TEXT
       )`,
      'CREATE INDEX IF NOT EXISTS idx_pk_matches_creator ON pk_matches (creator_id, created_at)',
      `CREATE TABLE IF NOT EXISTS pk_participants (
         match_id TEXT NOT NULL REFERENCES pk_matches (id) ON DELETE CASCADE,
         user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         role TEXT NOT NULL CHECK (role IN ('creator', 'opponent')),
         status TEXT NOT NULL CHECK (status IN ('inviting', 'invited', 'planning', 'ready', 'active', 'finished', 'declined', 'cancelled')),
         gender TEXT CHECK (gender IS NULL OR gender IN ('male', 'female', 'other')),
         ready_at TEXT,
         finished_at TEXT,
         session_id TEXT,
         PRIMARY KEY (match_id, user_id)
       )`,
      'CREATE INDEX IF NOT EXISTS idx_pk_participants_user ON pk_participants (user_id)',
      `CREATE TABLE IF NOT EXISTS pk_exercise_proposals (
         id TEXT PRIMARY KEY,
         match_id TEXT NOT NULL REFERENCES pk_matches (id) ON DELETE CASCADE,
         exercise_id TEXT NOT NULL REFERENCES exercises (id) ON DELETE CASCADE,
         proposed_by TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
         created_at TEXT NOT NULL,
         responded_at TEXT
       )`,
      'CREATE INDEX IF NOT EXISTS idx_pk_proposals_match ON pk_exercise_proposals (match_id, created_at)',
      `CREATE TABLE IF NOT EXISTS throws (
         id TEXT PRIMARY KEY,
         from_user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         to_user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         from_name TEXT,
         type TEXT NOT NULL CHECK (type IN ('egg', 'tomato', 'rose', 'cabbage')),
         count INTEGER NOT NULL CHECK (count BETWEEN 1 AND 10),
         source TEXT,
         match_id TEXT,
         created_at TEXT NOT NULL,
         played_at TEXT
       )`,
      'CREATE INDEX IF NOT EXISTS idx_throws_inbox ON throws (to_user_id, played_at, created_at)',
      'CREATE INDEX IF NOT EXISTS idx_throws_daily_limit ON throws (from_user_id, to_user_id, created_at)',
      `CREATE TABLE IF NOT EXISTS realtime_tickets (
         id TEXT PRIMARY KEY,
         ticket TEXT NOT NULL UNIQUE,
         user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         room TEXT NOT NULL,
         created_at TEXT NOT NULL,
         expires_at TEXT NOT NULL,
         used_at TEXT
       )`,
      'CREATE INDEX IF NOT EXISTS idx_realtime_tickets_expiry ON realtime_tickets (expires_at)',
    ]
    for (const sql of statements) await env.DB.prepare(sql).run()

    // PK lists live in workout_lists (sessions require one) but are hidden from
    // My Workouts; this also marks lists that predate the flag.
    await this.ensurePkListColumn()

    this._pkSchemaReady = true
  },

  async ensurePlanColumn() {
    if (this._planColumnReady) return
    const { results } = await env.DB.prepare('PRAGMA table_info(users)').all()
    if (!results.some((c) => c.name === 'plan')) {
      await env.DB.prepare('ALTER TABLE users ADD COLUMN plan TEXT').run()
    }
    this._planColumnReady = true
  },

  // token_version postdates the original users schema. Existing databases get
  // the column lazily on the first authenticated request (same pattern as the
  // other ensure* migrations); fresh ones carry it via schema.sql.
  async ensureTokenVersionColumn() {
    if (this._tokenVersionColumnReady) return
    const { results } = await env.DB.prepare('PRAGMA table_info(users)').all()
    if (!results.some((c) => c.name === 'token_version')) {
      await env.DB.prepare("ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0").run()
    }
    this._tokenVersionColumnReady = true
  },

  // name_es postdates the original exercises schema. Existing D1 databases
  // get it on first exercise read; fresh databases already have it via schema.
  async ensureNameEsColumn() {
    if (this._nameEsColumnReady) return
    const { results } = await env.DB.prepare('PRAGMA table_info(exercises)').all()
    if (!results.some((c) => c.name === 'name_es')) {
      await env.DB.prepare('ALTER TABLE exercises ADD COLUMN name_es TEXT').run()
      const statements = Object.entries(exerciseNamesEs)
        .filter(([id, name]) => !id.startsWith('_') && typeof name === 'string' && name.trim())
        .map(([id, name]) =>
          env.DB
            .prepare('UPDATE exercises SET name_es = ? WHERE id = ? AND name_es IS NULL')
            .bind(name.trim(), id),
        )
      for (let i = 0; i < statements.length; i += 500) {
        await env.DB.batch(statements.slice(i, i + 500))
      }
    }
    this._nameEsColumnReady = true
  },

  // --- Weigh-in history (journal bodyweight card) ---

  async ensureWeighInTable() {    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS bodyweight_log (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        weight REAL NOT NULL,
        unit TEXT NOT NULL DEFAULT 'kg',
        logged_at TEXT NOT NULL
      )`,
    ).run().catch(() => {})
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_bw_user_date ON bodyweight_log (user_id, logged_at)').run().catch(() => {})
  },

  async listWeighIns(userId) {
    await this.ensureWeighInTable()
    const { results } = await env.DB
      .prepare('SELECT * FROM bodyweight_log WHERE user_id = ? ORDER BY logged_at ASC')
      .bind(userId)
      .all()
    return (results || []).map(toWeighIn)
  },

  async logWeighIn(userId, weight, unit = 'kg', loggedAt = null) {
    const w = Number(weight)
    if (!isPositiveNumber(w)) throw new Error('weight must be a positive number')
    const u = unit === 'lbs' ? 'lbs' : 'kg'
    const at = loggedAt || new Date().toISOString()
    if (Number.isNaN(new Date(at).getTime())) throw new Error('logged_at must be a valid date')
    await this.ensureWeighInTable()
    const id = crypto.randomUUID()
    await env.DB
      .prepare('INSERT INTO bodyweight_log (id, user_id, weight, unit, logged_at) VALUES (?, ?, ?, ?, ?)')
      .bind(id, userId, w, u, at)
      .run()
    await syncCanonicalBodyweight(userId)
    const row = await env.DB.prepare('SELECT * FROM bodyweight_log WHERE id = ?').bind(id).first()
    return { entry: toWeighIn(row), user: await this.getUserById(userId) }
  },

  async deleteWeighIn(userId, id) {
    await this.ensureWeighInTable()
    const row = await env.DB.prepare('SELECT * FROM bodyweight_log WHERE id = ? AND user_id = ?').bind(id, userId).first()
    if (!row) return null
    await env.DB.prepare('DELETE FROM bodyweight_log WHERE id = ? AND user_id = ?').bind(id, userId).run()
    await syncCanonicalBodyweight(userId)
    return { user: await this.getUserById(userId) }
  },

  async setTargetWeight(userId, targetWeight) {
    const tw = targetWeight === null ? null : Number(targetWeight)
    if (tw !== null && !isPositiveNumber(tw)) throw new Error('target weight must be a positive number')
    const update = () => env.DB.prepare('UPDATE users SET target_weight = ? WHERE id = ?').bind(tw, userId).run()
    await update()
    return this.getUserById(userId)
  },

  async getSession(sessionId) {
    const session = await env.DB.prepare('SELECT * FROM workout_sessions WHERE id = ?').bind(sessionId).first()
    if (!session) return null
    return toSessionDetail(session, await getSessionSets(sessionId))
  },

  async getOwnedSession(userId, sessionId) {
    const session = await getOwnedSessionRow(userId, sessionId)
    if (!session) return null
    return toSessionDetail(session, await getSessionSets(sessionId))
  },

  // All sessions across live AND soft-deleted lists — feeds the journal.
  async listAllSessionsForUser(userId) {
    const { results } = await env.DB
      .prepare(
        `SELECT s.* FROM workout_sessions s
         JOIN workout_lists l ON l.id = s.list_id
         WHERE l.user_id = ?
         ORDER BY s.started_at DESC`,
      )
      .bind(userId)
      .all()
    const sessions = await Promise.all(results.map((s) => this.getSession(s.id)))
    return sessions.filter(Boolean)
  },

  async listSessionsForList(userId, listId) {
    const list = await env.DB.prepare(SELECT_LIST_BY_ID).bind(listId, userId).first()
    if (!list) return null
    const { results } = await env.DB
      .prepare('SELECT * FROM workout_sessions WHERE list_id = ? ORDER BY started_at DESC')
      .bind(listId)
      .all()
    const sessions = await Promise.all(results.map((s) => this.getSession(s.id)))
    return sessions.filter(Boolean)
  },

  async logSet(userId, sessionId, exerciseId, setNumber, reps, weight, weightUnit, rir, effortScale) {
    const session = await getOwnedSessionRow(userId, sessionId)
    if (!session) return null
    if (session.completed_at) return null
    const id = crypto.randomUUID()
    const rirValue = normalizeRir(rir)
    const normalizedScale = normalizeEffortScale(effortScale)
    const scaleValue = normalizedScale === 'off' ? 'rir' : normalizedScale
    const insertFull = () => env.DB
      .prepare(
        'INSERT INTO workout_session_sets (id, session_id, exercise_id, set_number, reps, weight, weight_unit, rir, effort_scale) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(id, sessionId, exerciseId, setNumber, reps ?? null, weight ?? null, weightUnit || 'kg', rirValue, scaleValue)
      .run()
    await insertFull()
    return this.getSession(sessionId)
  },

  async deleteSet(userId, sessionId, setId) {
    const session = await getOwnedSessionRow(userId, sessionId)
    if (!session) return null
    if (session.completed_at) return null
    await env.DB
      .prepare('DELETE FROM workout_session_sets WHERE id = ? AND session_id = ?')
      .bind(setId, sessionId)
      .run()
    return this.getSession(sessionId)
  },

  async completeSession(userId, sessionId) {
    const session = await getOwnedSessionRow(userId, sessionId)
    if (!session) return null
    if (session.completed_at) return this.getSession(sessionId)
    const full = await this.getSession(sessionId)
    const sets = full?.sets || []
    const invalid = sets.filter((s) => !hasReps(s) && hasWeight(s))
    if (invalid.length > 0) {
      const err = new Error(
        `${invalid.length} set${invalid.length === 1 ? '' : 's'} need${invalid.length === 1 ? 's' : ''} reps before finishing`,
      )
      err.code = 'INCOMPLETE_SETS'
      err.incompleteIds = invalid.map((s) => s.id)
      err.incompleteCount = invalid.length
      throw err
    }
    const emptyIds = sets.filter((s) => !hasReps(s) && !hasWeight(s)).map((s) => s.id)
    const validCount = sets.filter((s) => hasReps(s)).length
    if (validCount === 0) {
      const err = new Error('Log at least one set with reps before finishing')
      err.code = 'EMPTY_SESSION'
      err.incompleteCount = 0
      throw err
    }
    let removedEmptySets = 0
    for (const id of emptyIds) {
      await env.DB
        .prepare('DELETE FROM workout_session_sets WHERE id = ? AND session_id = ?')
        .bind(id, sessionId)
        .run()
      removedEmptySets += 1
    }
    await env.DB
      .prepare('UPDATE workout_sessions SET completed_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), sessionId)
      .run()
    const finished = await this.getSession(sessionId)
    if (finished) {
      finished.removedEmptySets = removedEmptySets
      // Points are a side effect of finishing: never fail the session because
      // the award could not be written.
      await this.awardSessionPoints(userId, sessionId, finished.sets).catch(() => {})
    }
    return finished
  },

  async updateSet(userId, sessionId, setId, reps, weight, weightUnit, rir, effortScale) {
    const session = await getOwnedSessionRow(userId, sessionId)
    if (!session) return null
    if (session.completed_at) return null
    // rir is only overwritten when the caller sends it; reps/weight edits from
    // older clients (or fields the UI didn't touch) must preserve the rating.
    const updates = ['reps = ?', 'weight = ?', 'weight_unit = ?']
    const values = [reps ?? null, weight ?? null, weightUnit || 'kg']
    if (rir !== undefined) {
      values.push(normalizeRir(rir))
      updates.push('rir = ?')
    }
    if (effortScale !== undefined) {
      const normalizedScale = normalizeEffortScale(effortScale)
      values.push(normalizedScale === 'off' ? 'rir' : normalizedScale)
      updates.push('effort_scale = ?')
    }
    values.push(setId, sessionId)
    const runUpdate = () => env.DB
      .prepare(
        `UPDATE workout_session_sets SET ${updates.join(', ')} WHERE id = ? AND session_id = ?`,
      )
      .bind(...values)
      .run()
    await runUpdate()
    return this.getSession(sessionId)
  },

  async deleteSession(userId, sessionId) {
    const session = await getOwnedSessionRow(userId, sessionId)
    if (!session) return false
    // Sets cascade via foreign key, but delete explicitly for DBs without FK enforcement.
    await env.DB.prepare('DELETE FROM workout_session_sets WHERE session_id = ?').bind(sessionId).run()
    const result = await env.DB.prepare('DELETE FROM workout_sessions WHERE id = ?').bind(sessionId).run()
    return result.meta.changes > 0
  },

  async deleteSessionsForList(userId, listId) {
    const list = await env.DB.prepare(SELECT_LIST_BY_ID).bind(listId, userId).first()
    if (!list) return null
    const { results } = await env.DB
      .prepare('SELECT id FROM workout_sessions WHERE list_id = ?')
      .bind(listId)
      .all()
    const ids = (results || []).map((r) => r.id)
    if (ids.length > 0) {
      await env.DB.prepare('DELETE FROM workout_session_sets WHERE session_id IN (SELECT id FROM workout_sessions WHERE list_id = ?)').bind(listId).run()
      await env.DB.prepare('DELETE FROM workout_sessions WHERE list_id = ?').bind(listId).run()
    }
    return { deleted: ids.length }
  },

  async updateUserGender(userId, gender) {
    return this.updateUserProfile(userId, { gender })
  },

  async updateUserProfile(userId, { email, gender, name, bodyweight, bodyweightUnit, unit, effortScale, timerSound, timerPlaySound, timerVibrate, timerFlash, showMuscleBubbles, memeMode, language, schedule, plan, theme }) {
    if (memeMode !== undefined) {
      await this.ensureMemeModeColumn()
    }
    if (theme !== undefined) {
      await this.ensureThemeColumn()
    }
    if (effortScale !== undefined) {
      await this.ensureEffortScaleOff()
    }
    if (schedule !== undefined) {
      // The schedule column postdates the original schema — older local D1
      // files need the ALTER before the first write (reads default to null).
      await this.ensureScheduleColumn()
    }
    if (unit !== undefined) {
      await this.ensureUnitColumn()
    }
    if (showMuscleBubbles !== undefined) {
      await this.ensureShowMuscleBubblesColumn()
    }
    if (bodyweight !== undefined || bodyweightUnit !== undefined) {
      let bw = bodyweight === null ? null : bodyweight !== undefined ? Number(bodyweight) : undefined
      if (bw !== undefined && bw !== null && !isPositiveNumber(bw)) throw new Error('bodyweight must be positive')
      const bwUnit = bodyweightUnit === 'lbs' ? 'lbs' : bodyweightUnit === 'kg' ? 'kg' : undefined
      const updateBodyweight = async () => {
        if (bw !== undefined && bwUnit !== undefined) {
          await env.DB.prepare('UPDATE users SET bodyweight = ?, bodyweight_unit = ? WHERE id = ?').bind(bw, bwUnit, userId).run()
        } else if (bw !== undefined) {
          await env.DB.prepare('UPDATE users SET bodyweight = ? WHERE id = ?').bind(bw, userId).run()
        } else if (bwUnit !== undefined) {
          await env.DB.prepare('UPDATE users SET bodyweight_unit = ? WHERE id = ?').bind(bwUnit, userId).run()
        }
      }
      await updateBodyweight()
    }
    if (unit !== undefined) {
      const cleanUnit = unit === 'lbs' ? 'lbs' : unit === 'kg' ? 'kg' : null
      if (!cleanUnit) throw new Error('unit must be kg or lbs')
      await env.DB.prepare('UPDATE users SET unit = ? WHERE id = ?').bind(cleanUnit, userId).run()
    }
    if (name !== undefined) {
      const cleanName = name === null ? null : normalizeDisplayName(name)
      if (name !== null && cleanName === null) return null
      const update = () => env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(cleanName, userId).run()
      await update()
    }
    if (email !== undefined) {
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''
      if (!cleanEmail) return null
      const current = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first()
      if (!current) return null
      if (cleanEmail !== String(current.email || '').toLowerCase()) {
        const taken = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(cleanEmail).first()
        if (taken && taken.id !== userId) {
          const err = new Error('Email already in use')
          err.code = 'EMAIL_TAKEN'
          throw err
        }
        try {
          await env.DB.prepare('UPDATE users SET email = ? WHERE id = ?').bind(cleanEmail, userId).run()
        } catch (err) {
          if (String(err?.message || '').toLowerCase().includes('unique')) {
            const conflict = new Error('Email already in use')
            conflict.code = 'EMAIL_TAKEN'
            throw conflict
          }
          throw err
        }
      }
    }
    if (gender !== undefined) {
      const clean = gender === null ? null : normalizeGender(gender)
      if (gender !== null && clean === null && String(gender).trim() !== '') return null
      await env.DB.prepare('UPDATE users SET gender = ? WHERE id = ?').bind(clean, userId).run()
    }
    if (effortScale !== undefined) {
      const clean = normalizeEffortScale(effortScale)
      if (this._effortScaleOffColumn) {
        // Legacy table: the CHECK only accepts 'rir'/'rpe', so "off" lives in
        // the side column (see ensureEffortScaleOff).
        await env.DB
          .prepare('UPDATE users SET effort_scale = ?, effort_scale_off = ? WHERE id = ?')
          .bind(clean === 'off' ? 'rir' : clean, clean === 'off' ? 1 : 0, userId)
          .run()
      } else {
        await env.DB.prepare('UPDATE users SET effort_scale = ? WHERE id = ?').bind(clean, userId).run()
      }
    }
    if (language !== undefined) {
      const clean = normalizeLanguage(language)
      const update = () => env.DB.prepare('UPDATE users SET language = ? WHERE id = ?').bind(clean, userId).run()
      await update()
    }
    if (schedule !== undefined) {
      // Null clears the plan; an object must pass normalizeSchedule.
      const clean = schedule === null ? null : normalizeSchedule(schedule)
      const update = () => env.DB
        .prepare('UPDATE users SET schedule = ? WHERE id = ?')
        .bind(clean === null ? null : JSON.stringify(clean), userId)
        .run()
      await update()
    }
    if (plan !== undefined) {
      // Questionnaire answers, validated in the route; stored as JSON text.
      const update = () => env.DB
        .prepare('UPDATE users SET plan = ? WHERE id = ?')
        .bind(plan === null ? null : JSON.stringify(plan), userId)
        .run()
      await update()
    }
    if (timerSound !== undefined || timerPlaySound !== undefined || timerVibrate !== undefined || timerFlash !== undefined) {
      const sets = []
      const vals = []
      if (timerSound !== undefined) {
        sets.push('timer_sound = ?')
        vals.push(normalizeTimerSound(timerSound))
      }
      if (timerPlaySound !== undefined) {
        sets.push('timer_sound_on = ?')
        vals.push(timerPlaySound ? 1 : 0)
      }
      if (timerVibrate !== undefined) {
        sets.push('timer_vibrate = ?')
        vals.push(timerVibrate ? 1 : 0)
      }
      if (timerFlash !== undefined) {
        sets.push('timer_flash = ?')
        vals.push(timerFlash ? 1 : 0)
      }
      vals.push(userId)
      const update = () => env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...vals).run()
      await update()
    }
    if (showMuscleBubbles !== undefined) {
      await env.DB
        .prepare('UPDATE users SET show_muscle_bubbles = ? WHERE id = ?')
        .bind(showMuscleBubbles ? 1 : 0, userId)
        .run()
    }
    if (memeMode !== undefined) {
      await env.DB
        .prepare('UPDATE users SET meme_mode = ? WHERE id = ?')
        .bind(normalizeMemeMode(memeMode), userId)
        .run()
    }
    if (theme !== undefined) {
      await env.DB
        .prepare('UPDATE users SET theme = ? WHERE id = ?')
        .bind(normalizeTheme(theme), userId)
        .run()
    }
    return this.getUserById(userId)
  },

  // Save (or re-save) the registration questionnaire answers. Refills simply
  // overwrite — the timestamp lets the UI show "last updated".
  async saveQuestionnaire(userId, answers) {
    const clean = normalizeQuestionnaire(answers)
    const row = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(userId).first()
    if (!row) return null
    await env.DB
      .prepare('UPDATE users SET questionnaire = ?, questionnaire_updated_at = ? WHERE id = ?')
      .bind(JSON.stringify(clean), new Date().toISOString(), userId)
      .run()
    return this.getUserById(userId)
  },

  async deleteUser(userId) {
    // Explicit deletes so account removal works even if FK enforcement is off.
    // Order: sets -> sessions -> list links -> lists -> custom exercises -> user.
    await env.DB
      .prepare(
        'DELETE FROM workout_session_sets WHERE session_id IN (SELECT s.id FROM workout_sessions s JOIN workout_lists l ON l.id = s.list_id WHERE l.user_id = ?)',
      )
      .bind(userId)
      .run()
    await env.DB
      .prepare('DELETE FROM workout_sessions WHERE list_id IN (SELECT id FROM workout_lists WHERE user_id = ?)')
      .bind(userId)
      .run()
    await env.DB
      .prepare('DELETE FROM workout_list_exercises WHERE list_id IN (SELECT id FROM workout_lists WHERE user_id = ?)')
      .bind(userId)
      .run()
    await env.DB.prepare('DELETE FROM workout_lists WHERE user_id = ?').bind(userId).run()
    await env.DB.prepare('DELETE FROM exercises WHERE user_id = ?').bind(userId).run()
    await env.DB.prepare('DELETE FROM bodyweight_log WHERE user_id = ?').bind(userId).run().catch(() => {})
    await env.DB.prepare('DELETE FROM exercise_media WHERE user_id = ?').bind(userId).run().catch(() => {})
    await env.DB.prepare('DELETE FROM friendships WHERE requester_id = ? OR addressee_id = ?').bind(userId, userId).run().catch(() => {})
    await env.DB.prepare('DELETE FROM monthly_report_log WHERE user_id = ?').bind(userId).run().catch(() => {})
    // PK / throw / ticket rows use the same child-first cleanup so account
    // removal works even when foreign keys are not enforced.
    await env.DB
      .prepare('DELETE FROM pk_exercise_proposals WHERE match_id IN (SELECT match_id FROM pk_participants WHERE user_id = ?) OR proposed_by = ?')
      .bind(userId, userId).run().catch(() => {})
    await env.DB
      .prepare('DELETE FROM pk_participants WHERE user_id = ? OR match_id IN (SELECT id FROM pk_matches WHERE creator_id = ?)')
      .bind(userId, userId).run().catch(() => {})
    await env.DB
      .prepare('DELETE FROM pk_matches WHERE creator_id = ? OR id NOT IN (SELECT match_id FROM pk_participants)')
      .bind(userId).run().catch(() => {})
    await env.DB.prepare('DELETE FROM throws WHERE from_user_id = ? OR to_user_id = ?').bind(userId, userId).run().catch(() => {})
    await env.DB.prepare('DELETE FROM realtime_tickets WHERE user_id = ?').bind(userId).run().catch(() => {})
    const result = await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(userId).run()
    return result.meta.changes > 0
  },

  // Weekly demo maintenance (cron trigger in wrangler.jsonc): delete every
  // registered user except PERMANENT_TEST_EMAIL, keeping that QA account and
  // all of its data. Child-first like deleteUser so it works even without FK
  // enforcement; the seeded exercise catalog (user_id IS NULL) is kept.
  async resetDemoData() {
    const otherUsers = '(SELECT id FROM users WHERE email != ?)'
    // Older DBs may predate these tables — never fail the reset over them.
    // Run before the batch so the user lookup still sees the rows to delete.
    await env.DB.prepare(`DELETE FROM bodyweight_log WHERE user_id IN ${otherUsers}`)
      .bind(PERMANENT_TEST_EMAIL).run().catch(() => {})
    await env.DB.prepare(`DELETE FROM exercise_media WHERE user_id IN ${otherUsers}`)
      .bind(PERMANENT_TEST_EMAIL).run().catch(() => {})
    await env.DB.prepare(`DELETE FROM friendships WHERE requester_id IN ${otherUsers} OR addressee_id IN ${otherUsers}`)
      .bind(PERMANENT_TEST_EMAIL).run().catch(() => {})
    await env.DB.prepare(`DELETE FROM monthly_report_log WHERE user_id IN ${otherUsers}`)
      .bind(PERMANENT_TEST_EMAIL).run().catch(() => {})
    await env.DB
      .prepare(`DELETE FROM pk_exercise_proposals WHERE match_id IN (SELECT match_id FROM pk_participants WHERE user_id IN ${otherUsers}) OR proposed_by IN ${otherUsers}`)
      .bind(PERMANENT_TEST_EMAIL, PERMANENT_TEST_EMAIL).run().catch(() => {})
    await env.DB
      .prepare(`DELETE FROM pk_participants WHERE user_id IN ${otherUsers} OR match_id IN (SELECT id FROM pk_matches WHERE creator_id IN ${otherUsers})`)
      .bind(PERMANENT_TEST_EMAIL, PERMANENT_TEST_EMAIL).run().catch(() => {})
    await env.DB
      .prepare(`DELETE FROM pk_matches WHERE creator_id IN ${otherUsers} OR id NOT IN (SELECT match_id FROM pk_participants)`)
      .bind(PERMANENT_TEST_EMAIL).run().catch(() => {})
    await env.DB
      .prepare(`DELETE FROM throws WHERE from_user_id IN ${otherUsers} OR to_user_id IN ${otherUsers}`)
      .bind(PERMANENT_TEST_EMAIL, PERMANENT_TEST_EMAIL).run().catch(() => {})
    await env.DB.prepare(`DELETE FROM realtime_tickets WHERE user_id IN ${otherUsers}`)
      .bind(PERMANENT_TEST_EMAIL).run().catch(() => {})

    const results = await env.DB.batch([
      env.DB.prepare(`DELETE FROM workout_session_sets WHERE session_id IN (SELECT id FROM workout_sessions WHERE list_id IN (SELECT id FROM workout_lists WHERE user_id IN ${otherUsers}))`).bind(PERMANENT_TEST_EMAIL),
      env.DB.prepare(`DELETE FROM workout_sessions WHERE list_id IN (SELECT id FROM workout_lists WHERE user_id IN ${otherUsers})`).bind(PERMANENT_TEST_EMAIL),
      env.DB.prepare(`DELETE FROM workout_list_exercises WHERE list_id IN (SELECT id FROM workout_lists WHERE user_id IN ${otherUsers})`).bind(PERMANENT_TEST_EMAIL),
      env.DB.prepare(`DELETE FROM workout_lists WHERE user_id IN ${otherUsers}`).bind(PERMANENT_TEST_EMAIL),
      env.DB.prepare(`DELETE FROM exercises WHERE user_id IS NOT NULL AND user_id IN ${otherUsers}`).bind(PERMANENT_TEST_EMAIL),
      env.DB.prepare('DELETE FROM users WHERE email != ?').bind(PERMANENT_TEST_EMAIL),
    ])
    return { deletedUsers: results[results.length - 1]?.meta?.changes ?? 0 }
  },
}

export default db
