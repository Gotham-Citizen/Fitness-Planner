// Structural-balance engine, adapted from openGym's structuralBalance.js (AGPL-3.0).
// Local shapes: sessions = [{ completedAt, bodyweight, bodyweightUnit, sets: [{ exercise_id, reps, weight, weight_unit }]}]
//               exercises = [{ id, equipment }]
// S = { sessions, exercises, bodyweightKg, gender }

import { isBodyweightExercise } from "./muscleMap"
import { DEFAULT_FORMULA,estimate1RM, FORMULAS, loadAtReps } from "./onerm"
import type { BalanceRole, BalanceTemplate } from "./structuralBalanceTemplates"
import { BALANCE_STATUSES, BORDERLINE_BAND_PCT, EVALUATION_MODES } from "./structuralBalanceTemplates"
import { LBS_TO_KG } from "./units"

// Types
import type { Exercise } from "../types/exercise"
import type { SessionLike, SetLike } from "../types/workout"

/** The best completed set found for one role. */
export type BestReading = {
  /** Estimated 1RM, when the role reads a load ratio. */
  estKg?: number
  /** Load read at the role's rep target, for bodyweight ratios. */
  repsKg?: number
  /** Logged plate weight (bodyweight excluded). */
  w: number
  r: number
  d: string | null
  exId: Exercise["id"]
}

/** One evaluated row of a balance table. */
export type BalanceRow = {
  roleId: string
  configuredExerciseId: Exercise["id"] | null
  targetPct?: number
  mappedExerciseId?: Exercise["id"] | null
  current: BestReading | null
  actualPct: number | null
  status: string
  needsBodyweight: boolean
  needsAnchor: boolean
}

type RatioContext = {
  anchorCurrent?: BestReading | null
  bodyweightKg: number
  targetPct?: number
}

type ComputeBalanceArgs = {
  sessions: readonly SessionLike[] | null | undefined
  exercises: Exercise[] | null | undefined
  template: BalanceTemplate
  bodyweightKg: number
  gender?: string | null
}

const kgOf = (n: number | string | null | undefined, unit?: string | null): number =>
  Number(n) * (/^lb/i.test(String(unit || "")) ? LBS_TO_KG : 1)

const byExercise = (exercises: Exercise[] | null | undefined): Map<Exercise["id"], Exercise> =>
  new Map((exercises || []).map((ex) => [ex.id, ex]))

// What one completed set actually moved, in kg. On a bodyweight exercise `weight` holds
// only *added* load, so the lifter's mass is added back (stamped session BW, else profile).
const setLoadKg = (
  session: SessionLike | null | undefined,
  ex: Exercise,
  set: SetLike,
  bodyweightKg: number,
): number | null => {
  const logged = kgOf(set?.weight || 0, set?.weight_unit ?? set?.weightUnit ?? "kg")
  if (!isBodyweightExercise(ex)) return logged
  const stamped = Number(session?.bodyweight) > 0
    ? kgOf(session?.bodyweight, session?.bodyweightUnit || "kg")
    : null
  const body = stamped ?? (bodyweightKg > 0 ? bodyweightKg : null)
  return body !== null && body > 0 ? body + logged : null
}

const unrounded1RM = (loadKg: number, reps: number): number | null => {
  if (estimate1RM(loadKg, reps) === null) return null
  const w = Number(loadKg)
  const r = Number(reps)
  if (r === 1) return w
  return FORMULAS[DEFAULT_FORMULA](w, Math.round(r))
}

/** Best reading across a whitelist of exercise ids: estimated 1RM, or load-for-reps. */
export const resolveCurrent = (
  sessions: readonly SessionLike[] | null | undefined,
  exercises: Exercise[] | null | undefined,
  exerciseIds: readonly Exercise["id"][],
  bodyweightKg: number,
  reps: number | null = null,
): BestReading | null => {
  const map = byExercise(exercises)
  const targetReps = Number(reps) || 0
  let best: BestReading | null = null
  for (const exId of exerciseIds) {
    const ex = map.get(exId)
    for (const session of sessions || []) {
      if (!session?.completedAt) continue
      for (const set of session.sets || []) {
        if ((set?.exercise_id || set?.exerciseId) !== exId) continue
        const r = Math.round(Number(set?.reps))
        if (!(r >= 1)) continue
        const loadKg = setLoadKg(session, ex || ({ id: exId } as Exercise), set, bodyweightKg)
        if (loadKg === null || !(loadKg > 0)) continue
        const kg = targetReps > 1 ? loadAtReps(loadKg, r, targetReps) : unrounded1RM(loadKg, r)
        if (kg === null) continue
        const previous = best ? (targetReps > 1 ? best.repsKg : best.estKg) ?? 0 : 0
        if (!best || kg > previous) {
          best = targetReps > 1
            ? { repsKg: kg, w: Number(set?.weight) || 0, r, d: session.completedAt, exId }
            : { estKg: kg, w: Number(set?.weight) || 0, r, d: session.completedAt, exId }
        }
      }
    }
  }
  return best
}

/** Best completed-set rep count across a whitelist, ignoring load. */
export const resolveCurrentReps = (
  sessions: readonly SessionLike[] | null | undefined,
  exerciseIds: readonly Exercise["id"][],
): BestReading | null => {
  let best: BestReading | null = null
  for (const exId of exerciseIds) {
    for (const session of sessions || []) {
      if (!session?.completedAt) continue
      for (const set of session.sets || []) {
        if ((set?.exercise_id || set?.exerciseId) !== exId) continue
        const r = Math.round(Number(set?.reps))
        if (!isFinite(r) || r < 1) continue
        if (!best || r > best.r) {
          best = { r, w: Number(set?.weight) || 0, d: session.completedAt, exId }
        }
      }
    }
  }
  return best
}

export const targetFor = (role: BalanceRole, gender?: string | null): number | undefined => {
  const gVal = String(gender || "").toLowerCase()
  const female = gVal === "female" || gVal === "other"
  if (role.evaluationMode === EVALUATION_MODES.REP_COUNT) {
    return female && role.repsTargetFemale != null ? role.repsTargetFemale : role.repsTarget
  }
  return female && role.targetPctFemale != null ? role.targetPctFemale : role.targetPct
}

export const ratioFor = (
  role: BalanceRole,
  current: BestReading,
  ctx: RatioContext,
): number | null => {
  if (role.evaluationMode === EVALUATION_MODES.LOAD_RATIO) {
    if (!ctx.anchorCurrent || !(Number(ctx.anchorCurrent.estKg) > 0)) return null
    return ((current.estKg ?? 0) / (ctx.anchorCurrent.estKg as number)) * 100
  }
  if (role.evaluationMode === EVALUATION_MODES.BODYWEIGHT_RATIO) {
    if (!(ctx.bodyweightKg > 0)) return null
    const kg = (role.reps ?? 0) > 1 ? current.repsKg : current.estKg
    return kg != null && kg > 0 ? (kg / ctx.bodyweightKg) * 100 : null
  }
  if (ctx.targetPct == null) return null
  return (current.r / ctx.targetPct) * 100
}

const EDGE_TOLERANCE_PCT = 1e-9

export const classify = (
  actualPct: number | null | undefined,
  targetPct: number | null | undefined,
): string => {
  if (actualPct === null || actualPct === undefined || !isFinite(actualPct)) return BALANCE_STATUSES.NO_DATA
  // No target configured behaved as WEAK before the types existed: keep it.
  if (targetPct === null || targetPct === undefined || !isFinite(targetPct)) return BALANCE_STATUSES.WEAK
  if (actualPct >= targetPct - EDGE_TOLERANCE_PCT) return BALANCE_STATUSES.BALANCED
  if (actualPct >= targetPct - BORDERLINE_BAND_PCT - EDGE_TOLERANCE_PCT) return BALANCE_STATUSES.BORDERLINE
  return BALANCE_STATUSES.WEAK
}

/** Pure ratio-computation entry point. Returns one row per role. */
export const computeBalance = ({
  sessions,
  exercises,
  template,
  bodyweightKg,
  gender,
}: ComputeBalanceArgs): BalanceRow[] => {
  const currentByRoleId = new Map<string, BestReading | null>(
    template.roles.map((role) => {
      const ids = role.exerciseIds
      const current = role.evaluationMode === EVALUATION_MODES.REP_COUNT
        ? resolveCurrentReps(sessions, ids)
        : resolveCurrent(
          sessions,
          exercises,
          ids,
          bodyweightKg,
          role.evaluationMode === EVALUATION_MODES.BODYWEIGHT_RATIO ? (role.reps ?? null) : null,
        )
      return [role.id, current]
    }),
  )
  return template.roles.map((role) => {
    const current = currentByRoleId.get(role.id) ?? null
    const targetPct = targetFor(role, gender)
    const classifyTarget = role.evaluationMode === EVALUATION_MODES.REP_COUNT ? 100 : targetPct
    const configuredExerciseId = role.exerciseIds[0] || null
    const base = { roleId: role.id, configuredExerciseId, targetPct }
    if (!current) {
      return {
        ...base,
        mappedExerciseId: null,
        current: null,
        actualPct: null,
        status: BALANCE_STATUSES.NO_DATA,
        needsBodyweight: needsBodyweight(role, current, bodyweightKg),
        needsAnchor: false,
      }
    }
    const anchorCurrent = role.anchorRoleId ? currentByRoleId.get(role.anchorRoleId) : current
    const actualPct = ratioFor(role, current, { anchorCurrent, bodyweightKg, targetPct })
    const needsAnchor = Boolean(role.anchorRoleId)
      && role.evaluationMode === EVALUATION_MODES.LOAD_RATIO
      && !(Number(anchorCurrent?.estKg) > 0)
    return {
      ...base,
      mappedExerciseId: current.exId,
      current,
      actualPct,
      status: classify(actualPct, classifyTarget),
      needsBodyweight: needsBodyweight(role, current, bodyweightKg),
      needsAnchor,
    }
  })
}

const needsBodyweight = (
  role: BalanceRole,
  current: BestReading | null | undefined,
  bodyweightKg: number,
): boolean => {
  if (bodyweightKg > 0 || role.evaluationMode === EVALUATION_MODES.REP_COUNT) return false
  if (current) return role.evaluationMode === EVALUATION_MODES.BODYWEIGHT_RATIO
  return false
}
