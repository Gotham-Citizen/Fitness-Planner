import type { WorkoutExerciseSettings } from "../../../hooks/useListExercises"

import type { WorkoutListExercise } from "../../../types/workout"

export const EMPTY: never[] = []
export const NO_PROPS = {}

/* Back swipe: the panel follows a drag that starts at the left edge and closes
   when it passes half the width, otherwise it springs back. */
export const SWIPE_EDGE_PX = 24
export const SWIPE_START_PX = 6
export const SWIPE_CANCEL_PX = 24
export const SWIPE_SETTLE_MS = 220
/* A removed row slides out right over this long, then leaves the list. Keep it
   in sync with `edit-workout-row-out` in editWorkoutRows.css. */
export const ROW_EXIT_MS = 220
/* Once the row has left, the exercise is only dropped from the plan when this
   undo window closes. */
export const UNDO_MS = 5000

/** The per-exercise settings the editor writes back. */
export type EditWorkoutSettingsPatch = WorkoutExerciseSettings

export const restSecsOf = (ex?: Partial<WorkoutListExercise> | null): number => {
  const n = Number(ex?.restSecs)
  return Number.isFinite(n) ? Math.min(1800, Math.max(5, Math.round(n))) : 60
}

export const restEnabledOf = (ex?: Partial<WorkoutListExercise> | null): boolean =>
  ex?.restEnabled === undefined ? true : Boolean(ex.restEnabled)

export const rirEnabledOf = (ex?: Partial<WorkoutListExercise> | null): boolean =>
  ex?.rirEnabled === undefined ? false : Boolean(ex.rirEnabled)
