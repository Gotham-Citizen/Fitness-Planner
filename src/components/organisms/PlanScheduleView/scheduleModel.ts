// Utils
import type { ScheduleEntry } from "../../../lib/schedule"
import { REST_DAY_VALUE } from "../../../lib/schedule"

import type { WorkoutList } from "../../../types/workout"

/** A routine option as the pickers render it. */
export type RoutineChoice = { value: string; label: string; icon: string }

// Natural Sunday→Saturday order for the loop-start weekday picker.
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6]

// The schedule type is chosen in the questionnaire, so the editor only has
// two steps: configure the saved mode, then preview it.
export const STEP_COUNT = 2
export const STEP_CONFIGURE = 1
export const STEP_PREVIEW = 2

/**
 * Routine choices for both editors. A saved routine id that no longer exists
 * is kept in its own option so the current value never silently disappears.
 */
export const buildScheduleChoices = ({
  workoutLists,
  t,
}: {
  workoutLists: WorkoutList[]
  t: (key: string, options?: Record<string, unknown>) => string
}) => {
  const routineLabel = (list: WorkoutList | null | undefined): string =>
    list?.name || t("schedule.missingRoutine")

  const routineChoices: RoutineChoice[] = (workoutLists || []).map((list: WorkoutList) => ({
    value: list.id,
    label: routineLabel(list),
    icon: "routine",
  }))

  const missingChoice = (listId: string | null | undefined): RoutineChoice | null => {
    if (!listId || workoutLists?.some((list: WorkoutList) => list.id === listId)) return null
    return { value: listId, label: t("schedule.missingRoutine"), icon: "routine" }
  }

  const withMissing = (listId: string | null | undefined): RoutineChoice[] => {
    const missing = missingChoice(listId)
    return missing ? [missing, ...routineChoices] : routineChoices
  }

  const fixedOptions = (listId: string | null | undefined): RoutineChoice[] => [
    { value: "", label: t("schedule.restDay"), icon: "rest" },
    ...withMissing(listId),
  ]

  const rotationOptions = (entry: ScheduleEntry): RoutineChoice[] => [
    { value: REST_DAY_VALUE, label: t("schedule.restDay"), icon: "rest" },
    ...withMissing(entry.type === "workout" ? entry.listId : ""),
  ]

  // Weekday relation to today, for the loop-start note and week-start note.
  const todayWeekday = new Date().getDay()
  const dayNote = (day: number): string | null => {
    const offset = (day - todayWeekday + 7) % 7
    return offset === 0 ? t("schedule.todayNote") : offset === 1 ? t("schedule.tomorrowNote") : null
  }

  return {
    routineLabel,
    fixedOptions,
    rotationOptions,
    loopDayNote: dayNote,
    weekStartDayNote: dayNote,
  }
}
