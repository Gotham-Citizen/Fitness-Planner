// The signed-in user's profile as the app reads it. The API returns a wider
// row; only the fields the client actually reads are declared, so a new one
// surfaces as a type error here instead of drifting silently.
// Types
import type { EffortScaleMode, WeightUnit } from "./workout"

import type { Schedule } from "../lib/schedule"

/** The questionnaire row as the profile API stores and returns it. */
export type UserQuestionnaire = {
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
}

export interface User {
  id: string
  name?: string | null
  email?: string | null
  friendCode?: string | null
  language?: string | null
  theme?: string | null
  unit?: WeightUnit | null
  bodyweight?: number | null
  bodyweightUnit?: WeightUnit | null
  targetWeight?: number | null
  gender?: string | null
  /** "off" is stored too: the user turned the per-set effort picker off. */
  effortScale?: EffortScaleMode | null
  memeMode?: string | null
  schedule?: Schedule | null
  questionnaire?: UserQuestionnaire | null
  /** When the questionnaire was last saved. */
  questionnaireUpdatedAt?: string | null
  timerSound?: string | null
  timerPlaySound?: boolean | null
  timerVibrate?: boolean | null
  timerFlash?: boolean | null
  /** Stored as 0/1 by the profile API. */
  showMuscleBubbles?: number | null
  points?: number | null
  createdAt?: string | null
}
