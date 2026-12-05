// Session calorie estimate, shared by the workout summary card
// (src/lib/calories.ts) and the monthly report (server/reporting.ts) so the two
// never quote different numbers for the same session.
//
// The first model keyed everything off external load (weight × reps), which
// left bodyweight and conditioning work stranded at the lightest tier: a
// burpee scored the same as a slow walk, because it logs no kilos. The activity
// class now sets the MET, and the session's duration is shared out by each
// movement's share of the work:
//
//   kcal = Σ MET_i × bodyKg × minutes_i / 60
//
// Values follow the Compendium of Physical Activities, coarsely: stretching
// 2.3, vigorous bodyweight conditioning (burpees, jump rope, high knees,
// mountain climbers) 8.0, moderate cardio machines and calisthenics strength
// 5.0. Loaded work keeps the original density ladder, so barbell sessions
// report what they always did. Like every MET estimate this is approximate —
// the summary already shows a ±30% note.

export const MET_STRETCH = 2.3
export const MET_CARDIO = 8.0
export const MET_MODERATE = 5.0

/** Loaded work: kg moved per minute per kg of bodyweight. */
export const metForDensity = (density: number): number => (density < 1.5 ? 3.5 : density < 3 ? 5 : 6)

export const ACTIVITY = {
  stretch: "stretch",
  cardio: "cardio",
  moderate: "moderate",
  loaded: "loaded",
} as const

/** The MET table a movement is scored against. */
export type Activity = (typeof ACTIVITY)[keyof typeof ACTIVITY]

/** The fields activityOf()/kcalForSession() read from a catalog movement. */
export interface MovementLike {
  category?: string | null
  equipment?: string | null
  name?: string | null
  weightKg?: number | null
}

/** A logged set as the calorie estimator sees it. */
export interface SessionSetLike extends MovementLike {
  reps?: number | string | null
}

/** A session's estimate. */
export interface SessionKcal {
  kcal: number
  met: number
}

/**
 * Which MET table a movement belongs to.
 *
 * `weightKg` is the set's external load: anything above zero is loaded work,
 * even when the movement itself is bodyweight (a weighted pull-up).
 */
export const activityOf = ({ category, equipment, name, weightKg }: MovementLike = {}): Activity => {
  if (Number(weightKg) > 0) return ACTIVITY.loaded
  if (/\bstretch/i.test(String(name ?? ""))) return ACTIVITY.stretch
  const cat = String(category ?? "").trim().toLowerCase()
  const eq = String(equipment ?? "").trim().toLowerCase()
  if (cat === "cardio") {
    // Burpees, jump rope, high knees: vigorous bodyweight conditioning.
    return eq === "body weight" || eq === "rope" || !eq ? ACTIVITY.cardio : ACTIVITY.moderate
  }
  // Calisthenics strength (push-ups, pull-ups, squats), and the fallback for a
  // movement whose catalog entry is gone: it still moved the body.
  if (eq === "body weight" || !eq) return ACTIVITY.moderate
  return ACTIVITY.loaded
}

const metOf = (activity: Activity, volume: number, minutesOf: number, bodyKg: number): number => {
  if (activity === ACTIVITY.loaded) return metForDensity(volume / minutesOf / bodyKg)
  if (activity === ACTIVITY.cardio) return MET_CARDIO
  if (activity === ACTIVITY.stretch) return MET_STRETCH
  return MET_MODERATE
}

/** Inputs for kcalForSession(). */
export interface SessionKcalInput {
  bodyKg?: number | null
  minutes?: number | null
  sets?: readonly SessionSetLike[] | null
}

/**
 * One session's estimate. `sets` entries are `{ reps, weightKg, category,
 * equipment, name }`; a set without reps still counts as one unit of work, so
 * the session is never silently empty. Returns zeros without a bodyweight or a
 * duration, so callers can hide the card (no invented fallback weight).
 */
export const kcalForSession = ({ bodyKg, minutes, sets = [] }: SessionKcalInput = {}): SessionKcal => {
  const kg = Number(bodyKg) || 0
  const mins = Number(minutes) || 0
  if (!(kg > 0) || !(mins > 0) || !sets?.length) return { kcal: 0, met: 0 }

  const byActivity = new Map<Activity, { work: number; volume: number }>()
  let work = 0
  for (const set of sets) {
    const reps = Number(set?.reps) || 0
    const weightKg = Number(set?.weightKg) || 0
    const units = reps > 0 ? reps : 1
    const activity = activityOf({ ...set, weightKg })
    const entry = byActivity.get(activity) || { work: 0, volume: 0 }
    entry.work += units
    entry.volume += weightKg * Math.max(0, reps)
    byActivity.set(activity, entry)
    work += units
  }
  if (!work) return { kcal: 0, met: 0 }

  let kcal = 0
  for (const [activity, entry] of byActivity) {
    const minutesOf = mins * (entry.work / work)
    kcal += metOf(activity, entry.volume, minutesOf, kg) * kg * (minutesOf / 60)
  }

  const rounded = Math.round(kcal * 10) / 10
  return { kcal: rounded, met: Math.round((rounded / kg / (mins / 60)) * 10) / 10 }
}
