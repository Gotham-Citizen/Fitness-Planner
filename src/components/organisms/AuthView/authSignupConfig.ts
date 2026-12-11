export const STEP_COUNT = 9

/** ARIA state the wizard puts on its fields while the form shows an error. */
export type FieldErrorAria = {
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}

/** How the plan repeats: fixed weekdays, or a rotation from the start day. */
export type ScheduleMode = "fixed" | "rotation"

export const SCHEDULE_MODES: readonly ScheduleMode[] = ["fixed", "rotation"]
export const LOOP_MIN = 1
export const LOOP_MAX = 6

export const EXPERIENCE_OPTIONS = [
  { id: "beginner", icon: "🌱" },
  { id: "intermediate", icon: "⚡" },
  { id: "advanced", icon: "🔥" },
]

export const GENDER_OPTIONS = [
  { id: "male", key: "male" },
  { id: "female", key: "female" },
  { id: "other", key: "other" },
]

export const MEME_PREFERENCE_OPTIONS = [
  { id: "cat", labelKey: "auth.memeCat", icon: "🐱" },
  { id: "dog", labelKey: "auth.memeDog", icon: "🐶" },
  { id: "both", labelKey: "auth.memeBoth", icon: "🐱🐶" },
  { id: "off", labelKey: "auth.memeNone", icon: "🚫" },
]

// Hero subtitle per signup step; login has a single subtitle.
export const STEP_SUBTITLE_KEYS: Record<number, string> = {
  1: "auth.subName",
  2: "auth.subGender",
  3: "auth.subGoal",
  4: "auth.subFocus",
  5: "auth.subSchedule",
  6: "auth.subEquipment",
  7: "auth.subBodyweight",
  8: "auth.subMeme",
  9: "auth.subSecure",
}

export const isValidName = (value?: string | null) => {
  const trimmed = String(value || "").trim()
  return trimmed.length >= 2 && trimmed.length <= 30
}
