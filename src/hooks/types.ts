// Shared prop contracts for the app-level hooks. `src/app` wires these hooks
// together, so the shapes below are the app's real state and callbacks rather
// than a per-hook local invention.
import type { Dispatch, SetStateAction } from "react"

// Types
import type { Exercise } from "../types/exercise"
import type { EffortScale, Session, WorkoutList } from "../types/workout"

/** A top-level route id (see `src/app/appViews.ts`). */
export type AppView = string

/** `t` from react-i18next. */
export type Translate = (key: string, options?: Record<string, unknown>) => string

/** Surfaces a failure to the toast/banner layer. */
export type ShowError = (message?: unknown) => void

/** Shows a short confirmation toast. */
export type ShowToast = (message: string) => void

/** Sends the visitor to the login page, optionally remembering the target view. */
export type GoLogin = (nextView?: AppView | null) => void

/** Opens the planner's exercise library. */
export type OpenPlannerExercises = () => void

export type Setter<T> = Dispatch<SetStateAction<T>>

/** Exercise ids as the catalog and API carry them. */
export type Id = string | number

/** The library's selected category/muscle pair. */
export type CatalogSelection = { category: string; target: string }

export type SessionSetter = Setter<Session | null>
export type SessionsSetter = Setter<Session[]>
export type WorkoutListsSetter = Setter<WorkoutList[]>
export type ExercisesSetter = Setter<Exercise[]>
export type SelectedExerciseSetter = Setter<Exercise | null>
export type ViewSetter = Setter<AppView>
export type EffortScaleValue = EffortScale
