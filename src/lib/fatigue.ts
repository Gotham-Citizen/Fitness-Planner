import { MUSCLES } from "./muscleMap"
import { emptyMuscleMap, sessionStartMs, sessionTonnages } from "./recoveryCompute"
import {
  FATIGUE_HALF_LIFE_MS,
  FATIGUE_MIN_SESSIONS,
  FATIGUE_REF_VOLUME,
  FATIGUE_SCAN_MS,
  halfLifeDecay,
} from "./recoveryMetrics"

// Types
import type { Exercise } from "../types/exercise"
import type { SessionLike } from "../types/workout"

/**
 * Per-muscle fatigue 0..1 (openGym model): chronological stimuli with a 36h half-life,
 * causal downward-only EWMA reference per muscle, saturating 1-exp(-v) normalization.
 */
export type FatigueArgs = {
  sessions?: readonly SessionLike[] | null
  exercises?: Exercise[] | null
  now?: number | string | Date
  bodyweightKg?: number
}

export const fatigueOf = ({
  sessions,
  exercises,
  now = Date.now(),
  bodyweightKg = 0,
}: FatigueArgs = {}) => {
  const nowMs = typeof now === "number" ? now : new Date(now).getTime()
  const result = emptyMuscleMap(0)
  if (!Number.isFinite(nowMs)) return result
  const byExercise = new Map<Exercise["id"], Exercise>((exercises || []).map((ex) => [ex.id, ex]))
  const cutoff = nowMs - FATIGUE_SCAN_MS
  const ordered = (sessions || [])
    .map((s, index) => ({ s, index, t: sessionStartMs(s) ?? NaN }))
    .filter((x) => Number.isFinite(x.t) && x.s?.completedAt && x.t > cutoff && x.t <= nowMs)
    .sort((a, b) => a.t - b.t || a.index - b.index)
  const references = emptyMuscleMap(FATIGUE_REF_VOLUME)
  type MuscleEvent = { t: number; stimulus: number }
  const byMuscle = Object.fromEntries(MUSCLES.map((slug) => [slug, [] as MuscleEvent[]])) as Record<string, MuscleEvent[]>
  for (const { s, t } of ordered) {
    const sums = sessionTonnages(s, byExercise, bodyweightKg)
    for (const slug of MUSCLES) {
      const stimulus = sums[slug]
      if (!(stimulus > 0)) continue
      byMuscle[slug].push({ t, stimulus: stimulus / references[slug] })
      const ewma = references[slug] + (stimulus - references[slug]) / FATIGUE_MIN_SESSIONS
      references[slug] = Math.min(references[slug], ewma)
    }
  }
  for (const slug of MUSCLES) {
    const events = byMuscle[slug].sort((a, b) => a.t - b.t)
    if (!events.length) { result[slug] = 0; continue }
    let value = 0
    let last = events[0].t
    for (const ev of events) {
      value *= halfLifeDecay(ev.t - last, FATIGUE_HALF_LIFE_MS)
      value += ev.stimulus
      last = ev.t
    }
    value *= halfLifeDecay(Math.max(0, nowMs - last), FATIGUE_HALF_LIFE_MS)
    result[slug] = 1 - Math.exp(-value)
  }
  return result
}
