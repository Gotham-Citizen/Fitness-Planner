import { ApiError, authHeaders, getApiBase, isObject, notifyAuthLost, parseExerciseCollection, readErrorBody, request } from "./client"

import type { Exercise } from "../../types/index"

/** An id as either spelling the app passes around (route params are strings). */
type Id = string | number

/** Filters accepted by the paginated catalog endpoint. */
export type ExercisePageParams = {
  target?: string | null
  category?: string | null
  equipment?: string | null
  difficulty?: number | null
  sort?: string | null
  lang?: string | null
  custom?: boolean
  limit?: number
  offset?: number
}

export type ExercisePage = { items: Exercise[]; total: number; hasMore: boolean }

export type NewExerciseInput = {
  name: string
  category: string
  target?: string | null
  equipment?: string | null
  gifUrl?: string | null
  instructionSteps?: unknown
  instructions?: string | null
  instructionsLang?: string | null
}

// --- Exercises (public library + own customs when logged in) ---

/** Optional scope for the unpaginated catalog endpoint. */
export type ExerciseCatalogScope = {
  /** Only public library rows (edge-cacheable; never includes custom exercises). */
  publicOnly?: boolean
  /** Only the signed-in user's custom exercises (never cached). */
  customOnly?: boolean
}

export const fetchExercises = async ({ publicOnly = false, customOnly = false }: ExerciseCatalogScope = {}) => {
  const query = new URLSearchParams()
  if (publicOnly) query.set("public", "1")
  if (customOnly) query.set("custom", "1")
  const suffix = query.toString()
  return parseExerciseCollection(await request(suffix ? `/exercises?${suffix}` : "/exercises"))
}

// Paginated catalog for the flat movement lists. `limit` switches the server
// into paginated mode; every filter is optional.
export const fetchExercisePage = async (params: ExercisePageParams = {}): Promise<ExercisePage> => {
  const query = new URLSearchParams()
  const filters = {
    target: params.target,
    category: params.category,
    equipment: params.equipment,
    difficulty: params.difficulty,
    sort: params.sort,
    lang: params.lang,
  }
  for (const [key, value] of Object.entries(filters)) {
    if (value != null && value !== "") query.set(key, String(value))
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
export const fetchExercise = async (id: Id): Promise<Exercise> => {
  const exercise = await request<unknown>(`/exercises/${encodeURIComponent(id)}`)
  if (!isObject(exercise) || typeof exercise.id !== "string") {
    throw new Error("Invalid exercise response")
  }
  return exercise as Exercise
}

// Cover images are produced by the API; cross-origin setups need the API base.
export const gifCoverUrl = (url: string) => `${getApiBase()}/api/gif-cover?url=${encodeURIComponent(url)}`

export const createExercise = ({
  name,
  category,
  target,
  equipment,
  gifUrl,
  instructionSteps,
  instructions,
  instructionsLang,
}: NewExerciseInput): Promise<Exercise> =>
  request<Exercise>("/exercises", { method: "POST", body: { name, category, target, equipment, gifUrl, instructionSteps, instructions, instructionsLang } })

export const updateExercise = (id: Id, fields: Record<string, unknown>): Promise<Exercise> =>
  request<Exercise>(`/exercises/${encodeURIComponent(id)}`, { method: "PUT", body: fields })

export const deleteExercise = (id: Id) =>
  request(`/exercises/${encodeURIComponent(id)}`, { method: "DELETE" })

// --- Exercise media (uploaded custom-exercise GIFs) ---
// Server stores uploads base64 in the PostgreSQL `exercise_media` table; raw
// GIFs are capped at 1.4 MB (base64 inflates by ~4/3) to keep rows small.
export const MAX_GIF_BYTES = 1400000

// Raw-body upload (the shared request() helper JSON-encodes bodies).
export const uploadExerciseGif = async (file: File) => {
  const res = await fetch(`${getApiBase()}/api/media`, {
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
      const data = readErrorBody(await res.json())
      if (data.error) message = data.error
    } catch {
      // keep default message
    }
    throw new ApiError(message, { status: res.status })
  }
  return res.json()
}
