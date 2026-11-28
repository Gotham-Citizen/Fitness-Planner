import { env } from 'cloudflare:workers'

import exerciseNamesEs from './curated/exercise-names-es.json'
import { isPositiveNumber } from './validate.js'
import { hasReps, hasWeight } from '../shared/setRules.js'
import { normalizeDisplayName, normalizeEffortScale, normalizeGender, normalizeMemeMode } from '../shared/normalize.js'

// The weekly demo reset preserves this QA account and all of its rows.
const PERMANENT_TEST_EMAIL = 'permanent-test@example.com'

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
    effortScale: normalizeEffortScale(row.effort_scale),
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
    plan: parsePlan(row.plan),
  }
}

// Sets are stored with canonical RIR + the scale they were logged with, so old
// RIR sets keep displaying as RIR after the user flips to RPE. Expose both
// snake_case (raw D1 row shape) and camelCase for frontend convenience.
function toSet(row) {
  if (!row) return row
  const scale = normalizeEffortScale(row.effort_scale ?? row.effortScale)
  return { ...row, effort_scale: scale, effortScale: scale }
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
    // Older D1 files predate the meme-mode column; add it before the insert.
    await this.ensureMemeModeColumn()
    // Expected to be pre-normalized by the signup route; store as JSON like
    // the retake endpoint does. Null = signup without survey answers.
    const questionnaireJson = questionnaire == null ? null : JSON.stringify(questionnaire)
    const insert = () => env.DB
      .prepare('INSERT INTO users (id, email, password_hash, created_at, gender, name, language, bodyweight, bodyweight_unit, questionnaire, questionnaire_updated_at, meme_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, email, passwordHash, createdAt, cleanGender, cleanName, cleanLanguage, bodyweight, bodyweightUnit, questionnaireJson, questionnaireJson ? createdAt : null, cleanMemeMode)
      .run()
    await insert()
    return this.getUserById(id)
  },

  async getUserById(id) {
    const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first()
    return row ? toUser(row) : null
  },

  async getUserByEmail(email) {
    const row = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first()
    return row ? { ...toUser(row), passwordHash: row.password_hash } : null
  },

  // Session revocation: every JWT carries the version it was issued with.
  // Bumping the user's version invalidates all previously issued tokens.
  async getUserTokenVersion(userId) {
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
    const { results: lists } = await env.DB
      .prepare('SELECT * FROM workout_lists WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC')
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

  async createWorkoutList(userId, name, exerciseId, exercises = null) {
    const trimmed = typeof name === 'string' ? name.trim() : ''
    const existing = await this.findWorkoutListByNameInsensitive(userId, trimmed)
    if (existing) throw conflictError(existing)
    const id = crypto.randomUUID()
    const createdAt = new Date().toISOString()
    const statements = [
      env.DB
        .prepare('INSERT INTO workout_lists (id, name, user_id, created_at) VALUES (?, ?, ?, ?)')
        .bind(id, trimmed, userId, createdAt),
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
    const scaleValue = normalizeEffortScale(effortScale)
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
    if (finished) finished.removedEmptySets = removedEmptySets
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
      values.push(normalizeEffortScale(effortScale))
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

  async updateUserProfile(userId, { email, gender, name, bodyweight, bodyweightUnit, unit, effortScale, timerSound, timerPlaySound, timerVibrate, timerFlash, showMuscleBubbles, memeMode, language, schedule, plan }) {
    if (memeMode !== undefined) {
      await this.ensureMemeModeColumn()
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
      const update = () => env.DB.prepare('UPDATE users SET effort_scale = ? WHERE id = ?').bind(clean, userId).run()
      await update()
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
