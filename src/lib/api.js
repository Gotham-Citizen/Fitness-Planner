const API_BASE = import.meta.env.VITE_API_BASE ?? ""
const REQUEST_TIMEOUT_MS = 15000

// Session lives in an HttpOnly cookie. The CSRF token arrives in the auth
// response and is replayed as a header on every state-changing request.
let csrfToken = null

export const setCsrfToken = (token) => {
  csrfToken = typeof token === "string" && token ? token : null
}

export const getCsrfToken = () => csrfToken

const isWrite = (method) => ["POST", "PUT", "PATCH", "DELETE"].includes(String(method || "GET").toUpperCase())

const authHeaders = (method) => {
  const headers = {}
  if (isWrite(method) && csrfToken) headers["X-CSRF-Token"] = csrfToken
  return headers
}

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value)

const parseUser = (value) => {
  if (!isObject(value) || typeof value.id !== "string" || !value.id) {
    throw new Error("Invalid account response")
  }
  return value
}

const parseExerciseCollection = (value) => {
  if (!Array.isArray(value)) throw new Error("Invalid exercise response")
  return value.filter((item) => isObject(item) && typeof item.id === "string")
}

const notifyAuthLost = (path) => {
  if (path.startsWith("/auth/login") || path.startsWith("/auth/signup")) return
  window.dispatchEvent(new CustomEvent("fitplan:auth-lost"))
}

const request = async (path, { method, body } = {}) => {
  const headers = { ...authHeaders(method) }
  if (body) headers["Content-Type"] = "application/json"
  const signal = typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(REQUEST_TIMEOUT_MS) : undefined
  let res
  try {
    res = await fetch(`${API_BASE}/api${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      credentials: "include",
      signal,
    })
  } catch (err) {
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      const timeoutError = new Error("Request timed out. Please try again.")
      timeoutError.code = "TIMEOUT"
      throw timeoutError
    }
    throw err
  }
  if (!res.ok) {
    if (res.status === 401) notifyAuthLost(path)
    let message = `Request failed (${res.status})`
    let existing
    let code
    let incompleteCount
    let incompleteIds
    try {
      const data = await res.json()
      if (data?.error) message = data.error
      if (data?.existing) existing = data.existing
      if (data?.code) code = data.code
      if (data?.incompleteCount !== undefined) incompleteCount = data.incompleteCount
      if (data?.incompleteIds) incompleteIds = data.incompleteIds
    } catch {
      // keep default message
    }
    const error = new Error(message)
    error.status = res.status
    if (existing) error.existing = existing
    if (code) error.code = code
    if (incompleteCount !== undefined) error.incompleteCount = incompleteCount
    if (incompleteIds) error.incompleteIds = incompleteIds
    throw error
  }
  return res.json()
}

// --- Auth ---

export const fetchCsrfToken = async () => {
  const { csrfToken: token } = await request("/auth/csrf")
  setCsrfToken(token)
  return token
}

export const signup = async (email, password, gender = null, name = null, language = null, questionnaire = null, bodyweight = null, bodyweightUnit = "kg", memeMode = "off") => {
  const data = await request("/auth/signup", { method: "POST", body: { email, password, gender, name, language, questionnaire, bodyweight, bodyweightUnit, memeMode } })
  setCsrfToken(data.csrfToken)
  return { user: parseUser(data.user) }
}

export const login = async (email, password) => {
  const data = await request("/auth/login", { method: "POST", body: { email, password } })
  setCsrfToken(data.csrfToken)
  return { user: parseUser(data.user) }
}

export const logout = () => request("/auth/logout", { method: "POST" })

export const fetchMe = async () => {
  const data = await request("/auth/me")
  return { user: parseUser(data.user) }
}

export const updateProfile = ({ email, gender, name, bodyweight, bodyweightUnit, unit, effortScale, timerSound, timerPlaySound, timerVibrate, timerFlash, showMuscleBubbles, memeMode, language, schedule } = {}) => {
  const body = {}
  if (email !== undefined) body.email = email
  if (gender !== undefined) body.gender = gender
  if (name !== undefined) body.name = name
  if (bodyweight !== undefined) body.bodyweight = bodyweight
  if (bodyweightUnit !== undefined) body.bodyweightUnit = bodyweightUnit
  if (unit !== undefined) body.unit = unit
  if (effortScale !== undefined) body.effortScale = effortScale
  if (timerSound !== undefined) body.timerSound = timerSound
  if (timerPlaySound !== undefined) body.timerPlaySound = timerPlaySound
  if (timerVibrate !== undefined) body.timerVibrate = timerVibrate
  if (timerFlash !== undefined) body.timerFlash = timerFlash
  if (showMuscleBubbles !== undefined) body.showMuscleBubbles = showMuscleBubbles
  if (memeMode !== undefined) body.memeMode = memeMode
  if (language !== undefined) body.language = language
  if (schedule !== undefined) body.schedule = schedule
  return request("/auth/profile", { method: "PUT", body })
}

// Save (or re-save) the registration questionnaire answers.
export const saveQuestionnaire = (answers) =>
  request("/auth/questionnaire", { method: "PUT", body: { answers } })

export const deleteAccount = () =>
  request("/auth/me", { method: "DELETE" })

// --- Exercises (public library + own customs when logged in) ---

export const fetchExercises = async () => parseExerciseCollection(await request("/exercises"))

// The catalog list is intentionally compact; instruction bodies load on demand.
export const fetchExercise = async (id) => {
  const exercise = await request(`/exercises/${id}`)
  if (!isObject(exercise) || typeof exercise.id !== "string") {
    throw new Error("Invalid exercise response")
  }
  return exercise
}

// Cover images are produced by the API; cross-origin setups need the API base.
export const gifCoverUrl = (url) => `${API_BASE}/api/gif-cover?url=${encodeURIComponent(url)}`

export const createExercise = ({ name, category, target, equipment, gifUrl, instructionSteps, instructions, instructionsLang }) =>
  request("/exercises", { method: "POST", body: { name, category, target, equipment, gifUrl, instructionSteps, instructions, instructionsLang } })

export const updateExercise = (id, fields) =>
  request(`/exercises/${id}`, { method: "PUT", body: fields })

export const deleteExercise = (id) =>
  request(`/exercises/${id}`, { method: "DELETE" })

// --- Exercise media (uploaded custom-exercise GIFs) ---
// Server stores uploads base64 in a single D1 row; D1 caps rows at 2 MB, so
// raw GIFs are capped well below that (base64 inflates by ~4/3).
export const MAX_GIF_BYTES = 1400000

// Raw-body upload (the shared request() helper JSON-encodes bodies).
export const uploadExerciseGif = async (file) => {
  const res = await fetch(`${API_BASE}/api/media`, {
    method: "POST",
    headers: {
      "Content-Type": file.type || "image/gif",
      ...authHeaders("POST"),
    },
    body: file,
    credentials: "include",
  })
  if (!res.ok) {
    if (res.status === 401) notifyAuthLost("/auth/media")
    let message = `Upload failed (${res.status})`
    try {
      const data = await res.json()
      if (data?.error) message = data.error
    } catch {
      // keep default message
    }
    throw new Error(message)
  }
  return res.json()
}

// --- Workout lists (private) ---

export const fetchWorkoutLists = () => request("/workoutlists")

export const createWorkoutList = (name, exerciseId) =>
  request("/workoutlists", { method: "POST", body: { name, exerciseId } })

// Preset/plan creation: the whole exercise sequence (with prescribed
// sets/reps and rest settings) in one call.
export const createWorkoutListWithExercises = (name, exercises) =>
  request("/workoutlists", { method: "POST", body: { name, exercises } })

export const renameWorkoutList = (id, name) =>
  request(`/workoutlists/${id}`, { method: "PUT", body: { name } })

export const findListByNameInsensitive = (lists, name) => {
  const trimmed = typeof name === "string" ? name.trim().toLowerCase() : ""
  if (!trimmed) return null
  return (lists || []).find((l) => typeof l?.name === "string" && l.name.toLowerCase() === trimmed) || null
}

export const deleteWorkoutList = (id) =>
  request(`/workoutlists/${id}`, { method: "DELETE" })

export const addExerciseToList = (listId, exerciseId, prescription = null) => {
  const body = { exerciseId }
  if (prescription) {
    if (prescription.restSecs !== undefined) body.restSecs = prescription.restSecs
    if (prescription.prescribedSets !== undefined) body.prescribedSets = prescription.prescribedSets
    if (prescription.prescribedReps !== undefined) body.prescribedReps = prescription.prescribedReps
  }
  return request(`/workoutlists/${listId}/exercises`, { method: "POST", body })
}

export const removeExerciseFromList = (listId, exerciseId) =>
  request(`/workoutlists/${listId}/exercises/${exerciseId}`, { method: "DELETE" })

export const updateWorkoutExerciseSettings = (listId, exerciseId, settings) =>
  request(`/workoutlists/${listId}/exercises/${exerciseId}`, { method: "PUT", body: settings })

// Manual ordering for the drag-to-reorder editor. `order` is the full list of
// the workouts exercise ids in the new sequence; the server rewrites the
// position column in one batch and returns the updated list.
export const reorderWorkoutListExercises = (listId, order) =>
  request(`/workoutlists/${listId}/exercises/reorder`, { method: "PUT", body: { order } })

// --- Workout Sessions (private) ---

export const createSession = (listId) =>
  request(`/workoutlists/${listId}/sessions`, { method: "POST" })

export const fetchSessionsForList = (listId) =>
  request(`/workoutlists/${listId}/sessions`)

export const fetchAllSessions = () =>
  request("/sessions")

export const fetchSession = (sessionId) =>
  request(`/sessions/${sessionId}`)

export const logSet = (sessionId, exerciseId, setNumber, reps, weight, weightUnit, rir = null, effortScale) => {
  const body = { exerciseId, setNumber, reps, weight, weightUnit, rir }
  if (effortScale !== undefined) body.effortScale = effortScale
  return request(`/sessions/${sessionId}/sets`, { method: "POST", body })
}

export const deleteSet = (sessionId, setId) =>
  request(`/sessions/${sessionId}/sets/${setId}`, { method: "DELETE" })

export const updateSet = (sessionId, setId, { reps, weight, weightUnit, rir, effortScale }) =>
  request(`/sessions/${sessionId}/sets/${setId}`, { method: "PUT", body: { reps, weight, weightUnit, rir, effortScale } })

export const completeSession = (sessionId) =>
  request(`/sessions/${sessionId}/complete`, { method: "PUT" })

export const updateSessionBodyweight = (sessionId, bodyweight, bodyweightUnit) =>
  request(`/sessions/${sessionId}/bodyweight`, { method: "PUT", body: { bodyweight, bodyweightUnit } })

export const deleteSession = (sessionId) =>
  request(`/sessions/${sessionId}`, { method: "DELETE" })

export const clearSessionsForList = (listId) =>
  request(`/workoutlists/${listId}/sessions`, { method: "DELETE" })

// --- Weigh-in history (journal bodyweight card) ---

export const fetchWeighIns = () =>
  request("/bodyweight")

export const logWeighIn = ({ weight, unit, loggedAt } = {}) =>
  request("/bodyweight", { method: "POST", body: { weight, unit, loggedAt } })

export const deleteWeighIn = (id) =>
  request(`/bodyweight/${id}`, { method: "DELETE" })

export const setTargetWeight = (targetWeight) =>
  request("/bodyweight/goal", { method: "PUT", body: { targetWeight } })
