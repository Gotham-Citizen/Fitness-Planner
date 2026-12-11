import { isBodyweightExercise, MUSCLES, musclesOf } from "./muscleMap"
import { titleCase } from "./muscles"
import { BODYWEIGHT_REF_KG, FATIGUE_REF_VOLUME, RECOVERY_HOURS } from "./recoveryMetrics"
import { LBS_TO_KG } from "./units"

// Types
import type { Exercise } from "../types/exercise"
import type { SessionLike, SetLike } from "../types/workout"

// A typical solid session lands around this total stimulus; scales the 0-100% bar.
const FATIGUE_SCALE = 3000

/** One muscle target's recovery row, as the views consume it. */
export type RecoveryRow = {
  key: string
  name: string
  label: string
  category: string
  categoryLabel: string
  percent: number
  state: string
  lastTrainedAt: string | null
  setCount: number
}

/** Accumulator while a target is being scored. */
type RecoveryTarget = Omit<RecoveryRow, "percent" | "state"> & { fatigue: number }

const weightKg = (set: SetLike | null | undefined): number => {
  const raw = typeof set?.weight === "number" ? set.weight : parseFloat(String(set?.weight ?? ""))
  const w = Number.isFinite(raw) ? raw : 0
  const unit = String(set?.weight_unit ?? set?.weightUnit ?? "kg").toLowerCase()
  return unit === "lbs" ? w * LBS_TO_KG : w
}

const repsOf = (set: SetLike | null | undefined): number => {
  const raw = typeof set?.reps === "number" ? set.reps : parseInt(String(set?.reps ?? ""), 10)
  return Number.isFinite(raw) && raw > 0 ? raw : 1
}

const sessionTime = (session: SessionLike | null | undefined): string | null => {
  return session?.completedAt || session?.startedAt || null
}

const stateFor = (percent: number): string => {
  if (percent >= 85) return "recovered"
  if (percent >= 40) return "recovering"
  return "fatigued"
}

/**
 * Per-target (muscle) recovery from completed sessions.
 *
 * Each logged set adds fatigue proportional to its volume (reps x weight,
 * lbs normalized to kg), decaying linearly to zero over `recoveryHours`
 * from the session date. Muscles never trained (or fully decayed) report 100%.
 */
export type ComputeRecoveryArgs = {
  exercises?: Exercise[] | null
  allSessions?: readonly SessionLike[] | null
  now?: number | string | Date
  recoveryHours?: number
}

export const computeRecovery = ({
  exercises,
  allSessions,
  now = Date.now(),
  recoveryHours = RECOVERY_HOURS,
}: ComputeRecoveryArgs = {}): RecoveryRow[] => {
  const nowMs = typeof now === "number" ? now : new Date(now).getTime()
  const windowMs = Math.max(1, recoveryHours) * 3600 * 1000

  const byExercise = new Map<Exercise["id"], Exercise>((exercises || []).map((ex) => [ex.id, ex]))
  const targets = new Map<string, RecoveryTarget>()

  const ensure = (ex: Exercise): RecoveryTarget => {
    const category = String(ex.category ?? "")
    const target = String(ex.target ?? "")
    const key = `${category}|||${target}`
    if (!targets.has(key)) {
      targets.set(key, {
        key,
        name: target,
        label: titleCase(target),
        category,
        categoryLabel: titleCase(category),
        fatigue: 0,
        lastTrainedAt: null,
        setCount: 0,
      })
    }
    return targets.get(key) as RecoveryTarget
  }

  // Seed every known target so untrained muscles show as recovered.
  for (const ex of exercises || []) ensure(ex)

  for (const session of allSessions || []) {
    if (!session || !session.completedAt) continue
    const at = sessionTime(session)
    const atMs = at ? new Date(at).getTime() : NaN
    if (!Number.isFinite(atMs) || atMs > nowMs) continue
    const elapsed = nowMs - atMs
    if (elapsed >= windowMs) continue
    const decay = 1 - elapsed / windowMs
    for (const set of session.sets || []) {
      const id = set?.exercise_id || set?.exerciseId
      if (!id) continue
      const ex = byExercise.get(id)
      if (!ex) continue
      const entry = ensure(ex)
      const load = Math.max(repsOf(set) * (weightKg(set) || 1), 1)
      entry.fatigue += load * decay
      entry.setCount += 1
      if (!entry.lastTrainedAt || atMs > new Date(entry.lastTrainedAt).getTime()) {
        entry.lastTrainedAt = at
      }
    }
  }

  return [...targets.values()].map((t) => {
    const percent = Math.round(Math.max(0, Math.min(100, 100 * (1 - t.fatigue / FATIGUE_SCALE))))
    return {
      key: t.key,
      name: t.name,
      label: t.label,
      category: t.category,
      categoryLabel: t.categoryLabel,
      percent: t.lastTrainedAt ? percent : 100,
      state: t.lastTrainedAt ? stateFor(percent) : "recovered",
      lastTrainedAt: t.lastTrainedAt,
      setCount: t.setCount,
    }
  })
}

// ---------- shared internals for fatigueOf / strengthOf ----------

export const emptyMuscleMap = (value: number): Record<string, number> =>
  Object.fromEntries(MUSCLES.map((slug) => [slug, value]))

export const sessionStartMs = (s: SessionLike | null | undefined): number | null => {
  const t = s?.startedAt || s?.completedAt
  const ms = t ? new Date(t).getTime() : NaN
  return Number.isFinite(ms) ? ms : null
}

export const loadKgFor = (
  ex: Exercise | null | undefined,
  set: SetLike | null | undefined,
  session: SessionLike | null | undefined,
  bodyweightKg: number,
): number => {
  const raw = typeof set?.weight === "number" ? set.weight : parseFloat(String(set?.weight ?? ""))
  const w = Number.isFinite(raw) ? Math.max(0, raw) : 0
  const unit = String(set?.weight_unit ?? set?.weightUnit ?? "kg").toLowerCase()
  const addedKg = unit === "lbs" || unit === "lb" ? w * LBS_TO_KG : w
  const isBw = isBodyweightExercise(ex)
  if (!isBw) return addedKg
  const stamped = session?.bodyweight ? Number(session.bodyweight) : NaN
  let bodyKg = BODYWEIGHT_REF_KG
  if (Number.isFinite(stamped) && stamped > 0) {
    const u = String(session?.bodyweightUnit || "kg").toLowerCase()
    bodyKg = (u === "lbs" || u === "lb" ? stamped * LBS_TO_KG : stamped)
  } else if (bodyweightKg > 0) {
    bodyKg = bodyweightKg
  }
  return bodyKg + addedKg
}

export const epley1RM = (load: number, reps?: number | null): number =>
  load * (1 + Math.min(reps || 1, 12) / 30)

export const session1RMs = (
  session: SessionLike | null | undefined,
  byExercise: Map<Exercise["id"], Exercise>,
  bodyweightKg: number,
): Map<string | number, number> => {
  const best = new Map<string | number, number>()
  for (const set of session?.sets || []) {
    const reps = Number(set?.reps) || 0
    if (!(reps > 0)) continue
    const id = set?.exercise_id || set?.exerciseId
    if (!id) continue
    const ex = byExercise.get(id)
    const load = loadKgFor(ex, set, session, bodyweightKg)
    if (!(load > 0)) continue
    const est = epley1RM(load, reps)
    if (!id) continue
    const previous = best.get(id)
    if (previous === undefined || est > previous) best.set(id, est)
  }
  return best
}

export const sessionTonnages = (
  session: SessionLike | null | undefined,
  byExercise: Map<Exercise["id"], Exercise>,
  bodyweightKg: number,
): Record<string, number> => {
  const sums = emptyMuscleMap(0)
  const oneRms = session1RMs(session, byExercise, bodyweightKg)
  for (const set of session?.sets || []) {
    const reps = Number(set?.reps) || 0
    if (!(reps > 0)) continue
    const id = set?.exercise_id || set?.exerciseId
    if (!id) continue
    const ex = byExercise.get(id)
    if (!ex) continue
    const load = loadKgFor(ex, set, session, bodyweightKg)
    const oneRm = oneRms.get(id) || 0
    let tonnage = load * reps
    const isBw = isBodyweightExercise(ex)
    if (!isBw && oneRm > 0 && load > 0) tonnage = tonnage * Math.min(1, load / oneRm) ** 1.5
    if (!(tonnage > 0)) tonnage = FATIGUE_REF_VOLUME / 3 / 10
    const weights = musclesOf(ex)
    for (const [slug, w] of Object.entries(weights) as [string, number][]) {
      if (slug in sums) (sums as Record<string, number>)[slug] += tonnage * w
    }
  }
  return sums
}
