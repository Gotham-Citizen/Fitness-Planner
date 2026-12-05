// The single REST client. Every screen calls these functions instead of
// touching fetch, so the API base, the CSRF header, the auth-lost event and the
// error shape live in exactly one place.
//
// Return types are the *exact* payload the Worker sends, wrapper objects
// included (`{ match }`, `{ throws }`, `{ friends, incoming, outgoing }`).
// Endpoints whose body has not been read back yet are typed as their wrapper
// key only; server/db.ts (worker phase) is what makes them authoritative.

import type {
  ApiErrorBody,
  CreateExerciseInput,
  Exercise,
  ExercisePage,
  ExercisePageParams,
  ExercisePrescription,
  ExerciseSummary,
  Friendships,
  Language,
  LogSetInput,
  MediaUpload,
  PkMatch,
  PointsState,
  QuestionnaireAnswers,
  RealtimeTicket,
  Schedule,
  SendThrowInput,
  SessionSet,
  Throw,
  UpdateExerciseInput,
  UpdateProfileInput,
  User,
  WeighIn,
  WorkoutList,
  WorkoutSession,
} from "../types/api.js"

import type { EffortScale, Gender, MemeMode, WeightUnit } from "../../shared/types.js"

const API_BASE: string = import.meta.env.VITE_API_BASE ?? ""
const REQUEST_TIMEOUT_MS = 15000

// Exposed for the Durable-Object websocket client. The API origin may be a
// different host in production, so the ws URL is derived from the same base.
export const getApiBase = (): string => API_BASE

export const realtimeWebSocketUrl = (room: string, ticket: string): string => {
  const configured = String(API_BASE || "").replace(/\/$/, "")
  const fallback = typeof window === "undefined" ? "" : `${window.location.protocol}//${window.location.host}`
  const base = configured || fallback
  const url = new URL("/api/realtime", base)
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
  url.searchParams.set("room", room)
  url.searchParams.set("ticket", ticket)
  return url.toString()
}

// Session lives in an HttpOnly cookie. The CSRF token arrives in the auth
// response and is replayed as a header on every state-changing request.
let csrfToken: string | null = null

export const setCsrfToken = (token: unknown): void => {
  csrfToken = typeof token === "string" && token ? token : null
}

export const getCsrfToken = (): string | null => csrfToken

/**
 * A failed API call. Replaces the previous ad-hoc `error.status = …` property
 * assignments, so every branch that reads `err.code` or `err.incompleteIds`
 * reads a declared field instead of a string-keyed guess.
 */
export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly existing?: unknown
  readonly incompleteCount?: number
  readonly incompleteIds?: string[]

  // A class constructor cannot be an arrow, so the repo's arrow-only rule is
  // waived here; the call sites and every method below are arrows/statements.
  // eslint-disable-next-line no-restricted-syntax
  constructor(message: string, init: {
    status?: number
    code?: string
    existing?: unknown
    incompleteCount?: number
    incompleteIds?: string[]
  } = {}) {
    super(message)
    this.name = "ApiError"
    this.status = init.status ?? 0
    if (init.code !== undefined) this.code = init.code
    if (init.existing !== undefined) this.existing = init.existing
    if (init.incompleteCount !== undefined) this.incompleteCount = init.incompleteCount
    if (init.incompleteIds !== undefined) this.incompleteIds = init.incompleteIds
  }
}

/** Request options the helpers below pass through. */
export interface RequestOptions {
  method?: string
  body?: unknown
}

const isWrite = (method?: string): boolean =>
  ["POST", "PUT", "PATCH", "DELETE"].includes(String(method || "GET").toUpperCase())

const authHeaders = (method?: string): Record<string, string> => {
  const headers: Record<string, string> = {}
  if (isWrite(method) && csrfToken) headers["X-CSRF-Token"] = csrfToken
  return headers
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)

// The guard is intentionally shallow: the cookie session identifies the
// account, and every consumer needs `id` to key its state.
const parseUser = (value: unknown): User => {
  if (!isObject(value) || typeof value.id !== "string" || !value.id) {
    throw new Error("Invalid account response")
  }
  return value as unknown as User
}

const parseExerciseCollection = (value: unknown): ExerciseSummary[] => {
  if (!Array.isArray(value)) throw new Error("Invalid exercise response")
  return value.filter((item) => isObject(item) && typeof item.id === "string") as unknown as ExerciseSummary[]
}

const notifyAuthLost = (path: string): void => {
  if (path.startsWith("/auth/login") || path.startsWith("/auth/signup")) return
  window.dispatchEvent(new CustomEvent("fitplan:auth-lost"))
}

const request = async <T>(
  path: string,
  { method, body }: RequestOptions = {},
  allowCsrfRetry = true,
): Promise<T> => {
  const headers = { ...authHeaders(method) }
  if (body) headers["Content-Type"] = "application/json"
  const signal = typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(REQUEST_TIMEOUT_MS) : undefined
  let res: Response
  try {
    res = await fetch(`${API_BASE}/api${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      credentials: "include",
      signal,
    })
  } catch (err) {
    const name = err instanceof Error ? err.name : ""
    if (name === "TimeoutError" || name === "AbortError") {
      throw new ApiError("Request timed out. Please try again.", { code: "TIMEOUT" })
    }
    throw err
  }
  if (!res.ok) {
    if (res.status === 401) notifyAuthLost(path)
    let message = `Request failed (${res.status})`
    const failure: ApiErrorBody = {}
    try {
      const data: ApiErrorBody = await res.json()
      if (data?.error) message = data.error
      if (data?.existing) failure.existing = data.existing
      if (data?.code) failure.code = data.code
      if (data?.incompleteCount !== undefined) failure.incompleteCount = data.incompleteCount
      if (data?.incompleteIds) failure.incompleteIds = data.incompleteIds
    } catch {
      // keep default message
    }
    // The CSRF cookie may have been rotated by another tab or replaced by a
    // login response after this page cached its token. Resync once and replay
    // the original request instead of leaving the user stuck on a 403.
    if (res.status === 403 && message === "CSRF token missing or invalid"
      && allowCsrfRetry && path !== "/auth/csrf") {
      await refreshCsrfToken()
      return request<T>(path, { method, body }, false)
    }
    throw new ApiError(message, { status: res.status, ...failure })
  }
  return await res.json() as T
}

// --- Auth ---

// Coalesce concurrent bootstraps (React StrictMode double-invokes effects in
// dev) so two /auth/csrf calls cannot leave the in-memory token out of sync.
let csrfInFlight: Promise<string> | null = null

const requestCsrfToken = async (): Promise<string> => {
  const { csrfToken: token } = await request<{ csrfToken: string }>("/auth/csrf")
  setCsrfToken(token)
  return token
}

export const fetchCsrfToken = (): Promise<string> => {
  if (!csrfInFlight) {
    csrfInFlight = requestCsrfToken().finally(() => { csrfInFlight = null })
  }
  return csrfInFlight
}

// Unlike fetchCsrfToken this always performs a fresh request, used by the
// one-shot 403 recovery in request().
export const refreshCsrfToken = (): Promise<string> => requestCsrfToken()

export const signup = async (
  email: string,
  password: string,
  gender: Gender | null = null,
  name: string | null = null,
  language: Language | null = null,
  questionnaire: QuestionnaireAnswers | null = null,
  bodyweight: number | null = null,
  bodyweightUnit: WeightUnit = "kg",
  memeMode: MemeMode = "off",
): Promise<{ user: User }> => {
  const data = await request<{ user: unknown; csrfToken?: string }>("/auth/signup", {
    method: "POST",
    body: { email, password, gender, name, language, questionnaire, bodyweight, bodyweightUnit, memeMode },
  })
  setCsrfToken(data.csrfToken)
  return { user: parseUser(data.user) }
}

export const login = async (email: string, password: string): Promise<{ user: User }> => {
  const data = await request<{ user: unknown; csrfToken?: string }>("/auth/login", {
    method: "POST",
    body: { email, password },
  })
  setCsrfToken(data.csrfToken)
  return { user: parseUser(data.user) }
}

export const logout = async (): Promise<void> => {
  try {
    await request<unknown>("/auth/logout", { method: "POST" })
  } finally {
    // Logout clears the CSRF cookie. Refresh it immediately so the next login
    // does not hit a one-shot 403 before request()'s CSRF retry kicks in.
    setCsrfToken(null)
    await refreshCsrfToken()
  }
}

export const fetchMe = async (): Promise<{ user: User }> => {
  const data = await request<{ user: unknown }>("/auth/me")
  return { user: parseUser(data.user) }
}

export const updateProfile = (input: UpdateProfileInput = {}): Promise<{ user: User }> => {
  const body: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) body[key] = value
  }
  return request<{ user: User }>("/auth/profile", { method: "PUT", body })
}

// Save (or re-save) the registration questionnaire answers.
export const saveQuestionnaire = (answers: QuestionnaireAnswers): Promise<{ user: User }> =>
  request<{ user: User }>("/auth/questionnaire", { method: "PUT", body: { answers } })

export const deleteAccount = (): Promise<{ ok: true }> =>
  request<{ ok: true }>("/auth/me", { method: "DELETE" })

// --- Exercises (public library + own customs when logged in) ---

export const fetchExercises = async (): Promise<ExerciseSummary[]> =>
  parseExerciseCollection(await request<unknown>("/exercises"))

// Paginated catalog for the flat movement lists. `limit` switches the server
// into paginated mode; every filter is optional.
export const fetchExercisePage = async (params: ExercisePageParams = {}): Promise<ExercisePage> => {
  const query = new URLSearchParams()
  const filterKeys = ["target", "category", "equipment", "difficulty", "sort", "lang"] as const
  for (const key of filterKeys) {
    const value = params[key]
    if (value !== null && value !== undefined && value !== "") query.set(key, String(value))
  }
  if (params.custom) query.set("custom", "1")
  query.set("limit", String(params.limit ?? 48))
  query.set("offset", String(params.offset ?? 0))
  const value = await request<{ items?: unknown; total?: unknown; hasMore?: unknown }>(`/exercises?${query.toString()}`)
  if (!value || !Array.isArray(value.items)) throw new Error("Invalid exercise page response")
  const total = Number(value.total)
  return {
    items: parseExerciseCollection(value.items),
    total: Number.isFinite(total) ? total : value.items.length,
    hasMore: Boolean(value.hasMore),
  }
}

// The catalog list is intentionally compact; instruction bodies load on demand.
export const fetchExercise = async (id: string): Promise<Exercise> => {
  const exercise = await request<Exercise>(`/exercises/${encodeURIComponent(id)}`)
  if (!isObject(exercise) || typeof exercise.id !== "string") {
    throw new Error("Invalid exercise response")
  }
  return exercise
}

// Cover images are produced by the API; cross-origin setups need the API base.
export const gifCoverUrl = (url: string): string => `${API_BASE}/api/gif-cover?url=${encodeURIComponent(url)}`

export const createExercise = (input: CreateExerciseInput): Promise<Exercise> =>
  request<Exercise>("/exercises", { method: "POST", body: input })

export const updateExercise = (id: string, fields: UpdateExerciseInput): Promise<Exercise> =>
  request<Exercise>(`/exercises/${encodeURIComponent(id)}`, { method: "PUT", body: fields })

export const deleteExercise = (id: string): Promise<{ ok: true }> =>
  request<{ ok: true }>(`/exercises/${encodeURIComponent(id)}`, { method: "DELETE" })

// --- Exercise media (uploaded custom-exercise GIFs) ---
// Server stores uploads base64 in a single D1 row; D1 caps rows at 2 MB, so
// raw GIFs are capped well below that (base64 inflates by ~4/3).
export const MAX_GIF_BYTES = 1400000

// Raw-body upload (the shared request() helper JSON-encodes bodies).
export const uploadExerciseGif = async (file: File): Promise<MediaUpload> => {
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
      const data: ApiErrorBody = await res.json()
      if (data?.error) message = data.error
    } catch {
      // keep default message
    }
    throw new ApiError(message, { status: res.status })
  }
  return await res.json() as MediaUpload
}

// --- Workout lists (private) ---

export const fetchWorkoutLists = (): Promise<WorkoutList[]> => request<WorkoutList[]>("/workoutlists")

export const createWorkoutList = (name: string, exerciseId: string): Promise<WorkoutList> =>
  request<WorkoutList>("/workoutlists", { method: "POST", body: { name, exerciseId } })

// Preset/plan creation: the whole exercise sequence (with prescribed
// sets/reps and rest settings) in one call.
export const createWorkoutListWithExercises = (
  name: string,
  exercises: readonly unknown[],
): Promise<WorkoutList> =>
  request<WorkoutList>("/workoutlists", { method: "POST", body: { name, exercises } })

export const renameWorkoutList = (id: string, name: string): Promise<WorkoutList> =>
  request<WorkoutList>(`/workoutlists/${encodeURIComponent(id)}`, { method: "PUT", body: { name } })

export const findListByNameInsensitive = (
  lists: readonly WorkoutList[] | null | undefined,
  name: string,
): WorkoutList | null => {
  const trimmed = typeof name === "string" ? name.trim().toLowerCase() : ""
  if (!trimmed) return null
  return (lists || []).find((l) => typeof l?.name === "string" && l.name.toLowerCase() === trimmed) || null
}

export const deleteWorkoutList = (id: string): Promise<{ ok: true }> =>
  request<{ ok: true }>(`/workoutlists/${encodeURIComponent(id)}`, { method: "DELETE" })

export const addExerciseToList = (
  listId: string,
  exerciseId: string,
  prescription: ExercisePrescription | null = null,
): Promise<WorkoutList> => {
  const body: Record<string, unknown> = { exerciseId }
  if (prescription) {
    if (prescription.restSecs !== undefined) body.restSecs = prescription.restSecs
    if (prescription.prescribedSets !== undefined) body.prescribedSets = prescription.prescribedSets
    if (prescription.prescribedReps !== undefined) body.prescribedReps = prescription.prescribedReps
  }
  return request<WorkoutList>(`/workoutlists/${encodeURIComponent(listId)}/exercises`, { method: "POST", body })
}

export const removeExerciseFromList = (listId: string, exerciseId: string): Promise<WorkoutList> =>
  request<WorkoutList>(
    `/workoutlists/${encodeURIComponent(listId)}/exercises/${encodeURIComponent(exerciseId)}`,
    { method: "DELETE" },
  )

export const updateWorkoutExerciseSettings = (
  listId: string,
  exerciseId: string,
  settings: Record<string, unknown>,
): Promise<WorkoutList> =>
  request<WorkoutList>(
    `/workoutlists/${encodeURIComponent(listId)}/exercises/${encodeURIComponent(exerciseId)}`,
    { method: "PUT", body: settings },
  )

// Manual ordering for the drag-to-reorder editor. `order` is the full list of
// the workouts exercise ids in the new sequence; the server rewrites the
// position column in one batch and returns the updated list.
export const reorderWorkoutListExercises = (listId: string, order: readonly string[]): Promise<WorkoutList> =>
  request<WorkoutList>(
    `/workoutlists/${encodeURIComponent(listId)}/exercises/reorder`,
    { method: "PUT", body: { order } },
  )

// --- Workout Sessions (private) ---

export const createSession = (listId: string): Promise<WorkoutSession> =>
  request<WorkoutSession>(`/workoutlists/${encodeURIComponent(listId)}/sessions`, { method: "POST" })

export const fetchSessionsForList = (listId: string): Promise<WorkoutSession[]> =>
  request<WorkoutSession[]>(`/workoutlists/${encodeURIComponent(listId)}/sessions`)

export const fetchAllSessions = (): Promise<WorkoutSession[]> => request<WorkoutSession[]>("/sessions")

export const fetchSession = (sessionId: string): Promise<WorkoutSession> =>
  request<WorkoutSession>(`/sessions/${encodeURIComponent(sessionId)}`)

export const logSet = (
  sessionId: string,
  exerciseId: string,
  setNumber: number,
  reps: number,
  weight: number | null,
  weightUnit: WeightUnit,
  rir: number | null = null,
  effortScale?: EffortScale,
): Promise<WorkoutSession> => {
  const body: LogSetInput & Record<string, unknown> = { exerciseId, setNumber, reps, weight, weightUnit, rir }
  if (effortScale !== undefined) body.effortScale = effortScale
  return request<WorkoutSession>(`/sessions/${encodeURIComponent(sessionId)}/sets`, { method: "POST", body })
}

export const deleteSet = (sessionId: string, setId: string): Promise<WorkoutSession> =>
  request<WorkoutSession>(
    `/sessions/${encodeURIComponent(sessionId)}/sets/${encodeURIComponent(setId)}`,
    { method: "DELETE" },
  )

export const updateSet = (
  sessionId: string,
  setId: string,
  { reps, weight, weightUnit, rir, effortScale }: {
    reps: number
    weight: number | null
    weightUnit: WeightUnit
    rir: number | null
    effortScale?: EffortScale
  },
): Promise<WorkoutSession> =>
  request<WorkoutSession>(
    `/sessions/${encodeURIComponent(sessionId)}/sets/${encodeURIComponent(setId)}`,
    { method: "PUT", body: { reps, weight, weightUnit, rir, effortScale } },
  )

export const completeSession = (sessionId: string): Promise<WorkoutSession> =>
  request<WorkoutSession>(`/sessions/${encodeURIComponent(sessionId)}/complete`, { method: "PUT" })

export const updateSessionBodyweight = (
  sessionId: string,
  bodyweight: number,
  bodyweightUnit: WeightUnit,
): Promise<WorkoutSession> =>
  request<WorkoutSession>(
    `/sessions/${encodeURIComponent(sessionId)}/bodyweight`,
    { method: "PUT", body: { bodyweight, bodyweightUnit } },
  )

export const deleteSession = (sessionId: string): Promise<{ ok: true }> =>
  request<{ ok: true }>(`/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" })

export const clearSessionsForList = (listId: string): Promise<unknown> =>
  request<unknown>(`/workoutlists/${encodeURIComponent(listId)}/sessions`, { method: "DELETE" })

// --- Weigh-in history (journal bodyweight card) ---

export const fetchWeighIns = (): Promise<WeighIn[]> => request<WeighIn[]>("/bodyweight")

export const logWeighIn = (
  { weight, unit, loggedAt }: { weight?: number; unit?: WeightUnit; loggedAt?: string } = {},
): Promise<WeighIn> =>
  request<WeighIn>("/bodyweight", { method: "POST", body: { weight, unit, loggedAt } })

export const deleteWeighIn = (id: string): Promise<{ ok: true }> =>
  request<{ ok: true }>(`/bodyweight/${encodeURIComponent(id)}`, { method: "DELETE" })

export const setTargetWeight = (targetWeight: number | null): Promise<{ user: User }> =>
  request<{ user: User }>("/bodyweight/goal", { method: "PUT", body: { targetWeight } })

// --- Friends (email / QR-code invites) ---

export const fetchFriends = (): Promise<Friendships> => request<Friendships>("/friends")

// Accepts either a friend code (string or { code }) or { email } for search.
export const lookupFriend = (value: string | { email?: string; code?: string }): Promise<unknown> => {
  const query = typeof value === "string"
    ? `code=${encodeURIComponent(value)}`
    : value?.email
      ? `email=${encodeURIComponent(value.email)}`
      : `code=${encodeURIComponent(value?.code || "")}`
  return request<unknown>(`/friends/lookup?${query}`)
}

export const addFriend = ({ email, code }: { email?: string; code?: string } = {}): Promise<unknown> =>
  request<unknown>("/friends/requests", { method: "POST", body: { email, code } })

export const acceptFriendRequest = (id: string): Promise<unknown> =>
  request<unknown>(`/friends/requests/${encodeURIComponent(id)}/accept`, { method: "POST" })

export const removeFriendRequest = (id: string): Promise<unknown> =>
  request<unknown>(`/friends/requests/${encodeURIComponent(id)}`, { method: "DELETE" })

export const removeFriend = (id: string): Promise<unknown> =>
  request<unknown>(`/friends/${encodeURIComponent(id)}`, { method: "DELETE" })

// --- PK challenges, throw effects and realtime tickets ---

export const fetchPkMatches = (): Promise<{ matches: PkMatch[] }> =>
  request<{ matches: PkMatch[] }>("/pk/matches")

export const fetchPkMatch = (matchId: string): Promise<{ match: PkMatch }> =>
  request<{ match: PkMatch }>(`/pk/matches/${encodeURIComponent(matchId)}`)

export const createPkMatch = (friendId: string): Promise<{ match: PkMatch | null }> =>
  request<{ match: PkMatch | null }>("/pk/matches", { method: "POST", body: { friendId } })

export const respondPkMatch = (matchId: string, accept: boolean): Promise<{ match: PkMatch | null }> =>
  request<{ match: PkMatch | null }>(
    `/pk/matches/${encodeURIComponent(matchId)}/respond`,
    { method: "POST", body: { accept } },
  )

export const cancelPkMatch = (matchId: string): Promise<{ match: PkMatch | null }> =>
  request<{ match: PkMatch | null }>(
    `/pk/matches/${encodeURIComponent(matchId)}/cancel`,
    { method: "POST" },
  )

export const proposePkExercise = (matchId: string, exerciseId: string): Promise<{ match: PkMatch | null }> =>
  request<{ match: PkMatch | null }>(
    `/pk/matches/${encodeURIComponent(matchId)}/exercises`,
    { method: "POST", body: { exerciseId } },
  )

export const respondPkExercise = (
  matchId: string,
  proposalId: string,
  approve: boolean,
): Promise<{ match: PkMatch | null }> =>
  request<{ match: PkMatch | null }>(
    `/pk/matches/${encodeURIComponent(matchId)}/exercises/${encodeURIComponent(proposalId)}/respond`,
    { method: "POST", body: { approve } },
  )

export const readyPkMatch = (matchId: string): Promise<{ match: PkMatch }> =>
  request<{ match: PkMatch }>(`/pk/matches/${encodeURIComponent(matchId)}/ready`, { method: "POST" })

export const deletePkMatch = (matchId: string): Promise<{ ok: true }> =>
  request<{ ok: true }>(`/pk/matches/${encodeURIComponent(matchId)}`, { method: "DELETE" })

export const finishPkMatch = (matchId: string, sessionId: string): Promise<{ match: PkMatch }> =>
  request<{ match: PkMatch }>(
    `/pk/matches/${encodeURIComponent(matchId)}/finish`,
    { method: "POST", body: { sessionId } },
  )

export const sendThrow = (input: SendThrowInput): Promise<{ throw: Throw }> =>
  request<{ throw: Throw }>("/throws", {
    method: "POST",
    body: {
      toUserId: input.toUserId,
      type: input.type,
      count: input.count,
      source: input.source,
      matchId: input.matchId,
    },
  })

export const fetchThrowInbox = (): Promise<{ throws: Throw[] }> =>
  request<{ throws: Throw[] }>("/throws/inbox")

export const markThrowPlayed = (throwId: string): Promise<unknown> =>
  request<unknown>(`/throws/${encodeURIComponent(throwId)}/played`, { method: "POST" })

export const fetchPoints = (): Promise<PointsState> => request<PointsState>("/points")

export const redeemShopItem = (type: string): Promise<PointsState & { redeemed: string; spent: number }> =>
  request<PointsState & { redeemed: string; spent: number }>("/points/redeem", { method: "POST", body: { type } })

export const getRealtimeTicket = (room: string): Promise<RealtimeTicket> =>
  request<RealtimeTicket>(`/realtime/ticket?room=${encodeURIComponent(room)}`)

/** Re-exported so screens can build a schedule without importing the DTO module. */
export type { Schedule, SessionSet, WorkoutList, WorkoutSession }
