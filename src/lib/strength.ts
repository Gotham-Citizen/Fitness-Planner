import { MUSCLES, musclesOf } from "./muscleMap"
import { emptyMuscleMap, sessionStartMs } from "./recoveryCompute"
import { halfLifeDecay, STRENGTH_FLOOR, STRENGTH_FULL_MS, STRENGTH_HALF_LIFE_MS } from "./recoveryMetrics"

// Types
import type { Exercise } from "../types/exercise"
import type { SessionLike } from "../types/workout"

/** The session/exercise inputs both strength helpers take. */
export type StrengthArgs = {
  sessions?: readonly SessionLike[] | null
  exercises?: Exercise[] | null
  now?: number | string | Date
}

/**
 * Retained per-muscle strength 0.5..1 plus trained-ness: 1.0 within 14d of
 * last stimulus, then 28d half-life toward the 0.5 floor. Never-trained
 * muscles sit at the floor with trained[slug] === false, so the view can
 * label "Not trained" distinctly from decayed "Weak".
 */
export const strengthMetaOf = ({ sessions, exercises, now = Date.now() }: StrengthArgs = {}) => {
  const nowMs = typeof now === "number" ? now : new Date(now).getTime()
  const latest: Record<string, number> = Object.fromEntries(MUSCLES.map((slug) => [slug, -Infinity]))
  const byExercise = new Map<Exercise["id"], Exercise>((exercises || []).map((ex) => [ex.id, ex]))
  for (const s of sessions || []) {
    if (!s?.completedAt) continue
    const t = sessionStartMs(s)
    if (t == null || !Number.isFinite(t)) continue
    for (const set of s.sets || []) {
      if (!(Number(set?.reps) > 0)) continue
      const id = set?.exercise_id || set?.exerciseId
      if (!id) continue
      const ex = byExercise.get(id)
      if (!ex) continue
      for (const slug of Object.keys(musclesOf(ex))) {
        if (slug in latest && t > latest[slug]) latest[slug] = t
      }
    }
  }
  const values = emptyMuscleMap(STRENGTH_FLOOR)
  const trained = Object.fromEntries(MUSCLES.map((slug) => [slug, Number.isFinite(latest[slug])]))
  if (!Number.isFinite(nowMs)) return { values, trained }
  for (const slug of MUSCLES) {
    const last = latest[slug]
    if (!Number.isFinite(last)) continue
    const age = nowMs - last
    values[slug] = age <= STRENGTH_FULL_MS ? 1 : Math.max(STRENGTH_FLOOR, halfLifeDecay(age - STRENGTH_FULL_MS, STRENGTH_HALF_LIFE_MS))
  }
  return { values, trained }
}

export const strengthOf = ({ sessions, exercises, now = Date.now() }: StrengthArgs = {}) => {
  return strengthMetaOf({ sessions, exercises, now }).values
}
