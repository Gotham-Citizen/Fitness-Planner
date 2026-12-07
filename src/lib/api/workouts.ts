import { request } from "./client"

import type { User } from "../../types/user"
import type { Session, WeighIn, WorkoutList } from "../../types/workout"

/** An id as either spelling the app passes around (route params are strings). */
type Id = string | number

/** Per-exercise prescription sent when a preset is saved as a list. */
type Prescription = {
  restSecs?: number
  prescribedSets?: number | null
  prescribedReps?: string | null
}

/** The editable fields of one logged set. */
type SetUpdate = {
  reps?: number | null
  weight?: number | null
  weightUnit?: string
  rir?: number | null
  effortScale?: string
}

/** The success envelope the write endpoints return when there is no payload. */
type Ok = { ok: boolean }

// --- Workout lists (private) ---

export const fetchWorkoutLists = (): Promise<WorkoutList[]> => request<WorkoutList[]>("/workoutlists")

export const createWorkoutList = (name: string, exerciseId?: Id | null): Promise<WorkoutList> =>
  request<WorkoutList>("/workoutlists", { method: "POST", body: { name, exerciseId } })

// Preset/plan creation: the whole exercise sequence (with prescribed
// sets/reps and rest settings) in one call.
export const createWorkoutListWithExercises = (name: string, exercises: readonly unknown[]): Promise<WorkoutList> =>
  request<WorkoutList>("/workoutlists", { method: "POST", body: { name, exercises } })

export const renameWorkoutList = (id: Id, name: string): Promise<WorkoutList> =>
  request<WorkoutList>(`/workoutlists/${encodeURIComponent(id)}`, { method: "PUT", body: { name } })

export const findListByNameInsensitive = <T extends { name?: string | null }>(
  lists: readonly T[] | null | undefined,
  name: unknown,
): T | null => {
  const trimmed = typeof name === "string" ? name.trim().toLowerCase() : ""
  if (!trimmed) return null
  return (lists || []).find((l) => typeof l?.name === "string" && l.name.toLowerCase() === trimmed) || null
}

export const deleteWorkoutList = (id: Id): Promise<Ok> =>
  request<Ok>(`/workoutlists/${encodeURIComponent(id)}`, { method: "DELETE" })

export const addExerciseToList = (listId: Id, exerciseId: Id, prescription: Prescription | null = null): Promise<WorkoutList> => {
  const body: Record<string, unknown> = { exerciseId }
  if (prescription) {
    if (prescription.restSecs !== undefined) body.restSecs = prescription.restSecs
    if (prescription.prescribedSets !== undefined) body.prescribedSets = prescription.prescribedSets
    if (prescription.prescribedReps !== undefined) body.prescribedReps = prescription.prescribedReps
  }
  return request<WorkoutList>(`/workoutlists/${encodeURIComponent(listId)}/exercises`, { method: "POST", body })
}

export const removeExerciseFromList = (listId: Id, exerciseId: Id): Promise<WorkoutList> =>
  request<WorkoutList>(`/workoutlists/${encodeURIComponent(listId)}/exercises/${encodeURIComponent(exerciseId)}`, { method: "DELETE" })

export const updateWorkoutExerciseSettings = (listId: Id, exerciseId: Id, settings: unknown): Promise<WorkoutList> =>
  request<WorkoutList>(`/workoutlists/${encodeURIComponent(listId)}/exercises/${encodeURIComponent(exerciseId)}`, { method: "PUT", body: settings })

// Manual ordering for the drag-to-reorder editor. `order` is the full list of
// the workouts exercise ids in the new sequence; the server rewrites the
// position column in one batch and returns the updated list.
export const reorderWorkoutListExercises = (listId: Id, order: readonly Id[]): Promise<WorkoutList> =>
  request<WorkoutList>(`/workoutlists/${encodeURIComponent(listId)}/exercises/reorder`, { method: "PUT", body: { order } })

// --- Workout Sessions (private) ---

export const createSession = (listId: Id): Promise<Session> =>
  request<Session>(`/workoutlists/${encodeURIComponent(listId)}/sessions`, { method: "POST" })

export const fetchSessionsForList = (listId: Id): Promise<Session[]> =>
  request<Session[]>(`/workoutlists/${encodeURIComponent(listId)}/sessions`)

export const fetchAllSessions = (): Promise<Session[]> =>
  request<Session[]>("/sessions")

export const fetchSession = (sessionId: Id): Promise<Session> =>
  request<Session>(`/sessions/${encodeURIComponent(sessionId)}`)

export const logSet = (
  sessionId: Id,
  exerciseId: Id,
  setNumber: number,
  reps: number | null,
  weight: number | null,
  weightUnit: string,
  rir: number | null = null,
  effortScale?: string,
): Promise<Session> => {
  const body: Record<string, unknown> = { exerciseId, setNumber, reps, weight, weightUnit, rir }
  if (effortScale !== undefined) body.effortScale = effortScale
  return request<Session>(`/sessions/${encodeURIComponent(sessionId)}/sets`, { method: "POST", body })
}

export const deleteSet = (sessionId: Id, setId: Id): Promise<Session> =>
  request<Session>(`/sessions/${encodeURIComponent(sessionId)}/sets/${encodeURIComponent(setId)}`, { method: "DELETE" })

export const updateSet = (sessionId: Id, setId: Id, { reps, weight, weightUnit, rir, effortScale }: SetUpdate): Promise<Session> =>
  request<Session>(`/sessions/${encodeURIComponent(sessionId)}/sets/${encodeURIComponent(setId)}`, { method: "PUT", body: { reps, weight, weightUnit, rir, effortScale } })

export const completeSession = (sessionId: Id): Promise<Session> =>
  request<Session>(`/sessions/${encodeURIComponent(sessionId)}/complete`, { method: "PUT" })

export const updateSessionBodyweight = (sessionId: Id, bodyweight: number | null, bodyweightUnit: string): Promise<Session> =>
  request<Session>(`/sessions/${encodeURIComponent(sessionId)}/bodyweight`, { method: "PUT", body: { bodyweight, bodyweightUnit } })

export const deleteSession = (sessionId: Id): Promise<Ok> =>
  request<Ok>(`/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" })

export const clearSessionsForList = (listId: Id): Promise<Ok & Record<string, unknown>> =>
  request<Ok & Record<string, unknown>>(`/workoutlists/${encodeURIComponent(listId)}/sessions`, { method: "DELETE" })

// --- Weigh-in history (journal bodyweight card) ---

export const fetchWeighIns = (): Promise<WeighIn[]> =>
  request<WeighIn[]>("/bodyweight")

export const logWeighIn = ({ weight, unit, loggedAt }: { weight?: number; unit?: string; loggedAt?: string } = {}): Promise<{ entry: WeighIn; user?: User }> =>
  request<{ entry: WeighIn; user?: User }>("/bodyweight", { method: "POST", body: { weight, unit, loggedAt } })

export const deleteWeighIn = (id: Id): Promise<{ user?: User }> =>
  request<{ user?: User }>(`/bodyweight/${encodeURIComponent(id)}`, { method: "DELETE" })

export const setTargetWeight = (targetWeight: number | null): Promise<{ user?: User }> =>
  request<{ user?: User }>("/bodyweight/goal", { method: "PUT", body: { targetWeight } })
