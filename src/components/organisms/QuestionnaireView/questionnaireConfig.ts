export const EXPERIENCE_OPTIONS: Array<{ id: string; icon: string }> = [
  { id: "beginner", icon: "🌱" },
  { id: "intermediate", icon: "⚡" },
  { id: "advanced", icon: "🔥" },
]

export const STEP_COUNT = 8

export const SCHEDULE_MODES: Array<"fixed" | "rotation"> = ["fixed", "rotation"]
export const LOOP_MIN = 1
export const LOOP_MAX = 6

/** A saved questionnaire, as the profile stores it. */
export type QuestionnaireAnswers = {
  goal?: string | null
  experience?: string | null
  focus?: string[] | null
  scheduleMode?: string | null
  daysPerWeek?: number | string | null
  workoutDays?: number | null
  restDays?: number | string | null
  equipment?: string | null
  sessionMinutes?: number | string | null
  bodyweight?: number | string | null
  bodyweightUnit?: string | null
  /** Whether saving should also generate a starter plan. */
  generatePlan?: boolean
}

/** The wizard's live answers: the profile fields, typed for the form, plus its
 * own local state (bodyweight is a text field until saved). */
export type QuestionnaireDraft = {
  goal: string | null
  experience: string | null
  focus: string[]
  scheduleMode: "fixed" | "rotation"
  daysPerWeek: number | null
  workoutDays: number
  restDays: number
  equipment: string | null
  sessionMinutes: number | null
  bodyweight: string
  bodyweightUnit: string
  generatePlan: boolean
}

/** One day of the rotation preview strip. */
export type LoopPreviewCell = { key: number; kind: "workout" | "rest"; label: string }
