/**
 * Workout domain records as the API returns them. Sessions and lists are mapped
 * to camelCase by the server (`toSessionDetail`, `getWorkoutList`), while a set
 * is the PostgreSQL row plus the normalized effort scale, so it keeps its snake_case
 * columns.
 */
import type { Exercise } from "./exercise"

export type WeightUnit = "kg" | "lbs"

/** The scale a set's effort rating is expressed in. */
export type EffortScale = "rir" | "rpe"

/** A set's scale once "rating off" is in play: rir, rpe, or no rating at all. */
export type EffortScaleMode = EffortScale | "off"

export interface WorkoutSet {
  id: string
  session_id?: string
  exercise_id: string
  set_number: number
  reps: number | null
  weight: number | null
  weight_unit: WeightUnit
  rir: number | null
  effort_scale: EffortScale
  /** Same value as `effort_scale`; the mapper emits both spellings. */
  effortScale?: EffortScale
}

export interface Session {
  /** Null until a workout is finished. */
  completedAt: string | null
  /** Snapshot of the list's name at training time. */
  listName: string | null
  bodyweight: number | null
  bodyweightUnit: WeightUnit
  id: string
  listId: string
  sets: WorkoutSet[]
  startedAt: string
  /** Blank sets the finish handler dropped; the summary reports the count. */
  removedEmptySets?: number | null
}

/** A catalog exercise placed in a list, with that list's per-exercise settings. */
export interface WorkoutListExercise extends Exercise {
  restSecs: number
  restEnabled: boolean
  rirEnabled: boolean
  /** Preset-plan guidance (e.g. 4 × "6-8"); null for freely planned exercises. */
  prescribedSets: number | null
  prescribedReps: string | null
}

export interface WorkoutList {
  /** Absent on the journal's synthetic "all history" list. */
  userId?: string
  createdAt?: string
  exercises: WorkoutListExercise[]
  id: string
  name: string
}

/**
 * The subset of a logged set the load/effort maths reads. Lib helpers accept
 * partial records (a set being edited, an optimistic row), so the fields are
 * optional and both the API's snake_case and the mapper's camelCase spellings
 * are allowed.
 */
export interface SetLike {
  exercise_id?: string | number
  exerciseId?: string | number
  reps?: number | string | null
  weight?: number | null
  weight_unit?: WeightUnit
  weightUnit?: WeightUnit
  /** Row values still arrive as strings from some endpoints/imports. */
  rir?: number | string | null
  effort_scale?: EffortScale
  effortScale?: EffortScale
  /** Pre-preference scale column on very old rows. */
  scale?: string | null
}

/** The subset of a session the load/effort maths reads. */
export interface SessionLike {
  id?: string
  completedAt?: string | null
  /** Some paths keep the API's snake_case date. */
  started_at?: string | null
  startedAt?: string | null
  bodyweight?: number | null
  bodyweightUnit?: WeightUnit
  sets?: SetLike[]
}

/** A bodyweight log entry: one point of the weigh-in trend. */
export interface WeighIn {
  id: string
  loggedAt: string
  unit: WeightUnit
  weight: number
}
