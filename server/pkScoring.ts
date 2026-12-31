// Server-authoritative PK scoring. All inputs come from stored workout
// sessions; the client never sends scores. Shared rank tables live in src/lib
// (pure data helpers, no React) so benchmarks stay in sync with the UI.

import { lookupExercise, buildExerciseMeta } from '../src/lib/exerciseIds'
import { matchTableForExercise, weightToKg } from '../src/lib/ranks'
import { clamp } from '../src/utils/math'

// Loosely typed rows: queries return snake_case columns, some legacy paths read
// the camelCase aliases, and ids have historically been string or number.
interface PkSet {
  exercise_id?: string | number | null
  exerciseId?: string | number | null
  reps?: number | string | null
  weight?: number | string | null
  weight_unit?: string | null
  weightUnit?: string | null
}

interface PkSession {
  startedAt?: string | null
  started_at?: string | null
  completedAt?: string | null
  completed_at?: string | null
  sets?: PkSet[] | null
}

interface PkExercise {
  id?: string | number | null
  name?: string | null
  category?: string | null
  equipment?: string | null
}

interface PkParticipant {
  user_id?: string | number | null
  userId?: string | number | null
  gender?: string | null
  user_gender?: string | null
}

/** One scored movement inside a lifter's side of the result. */
export interface PkScoreExercise {
  exerciseId: string | number
  name: string | null
  tableKey: string
  benchmarkKg: number
  estimated1RmKg: number
  volumeKg: number
  points: number
}

/** One lifter's side of the score, before it is folded into the breakdown. */
export interface PkScoreSide {
  total: number
  durationMs: number
  timeFactor: number
  exercises: PkScoreExercise[]
  normalizedVolume: number
}

/** The per-player detail block stored on a finished match. */
export interface PkScoreBreakdown {
  total: number
  durationMs: number
  totalVolumeKg: number
  timeFactor: number
  exercises: PkScoreExercise[]
}

export type PkTieBreak = 'draw' | 'score' | 'duration' | 'volume'

export interface PkMatchScore {
  winnerId: string | number | null
  scores: Record<string, number>
  tieBreak: PkTieBreak
  breakdown: Record<string, PkScoreBreakdown>
}

export interface PkMatchScoreInput {
  participants?: PkParticipant[]
  sessions?: Record<string, PkSession | null | undefined>
  exercises?: PkExercise[]
}

interface ExerciseTally {
  exerciseId: string | number
  name: string | null
  tableKey: string
  benchmarkKg: number
  eliteCapKg: number
  estimated1RmKg: number
  volumeKg: number
  points: number
}

interface ScoreSideInput {
  gender: string | null
  session: PkSession | null | undefined
  exercisesById: Map<string | number, PkExercise>
}


const numeric = (value: unknown): number => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

const round2 = (value: number): number => Math.round(value * 100) / 100

const scoreSide = ({ gender, session, exercisesById }: ScoreSideInput): PkScoreSide => {
  const byExercise = new Map<string | number, ExerciseTally>()
  for (const set of session?.sets || []) {
    const exerciseId = set.exercise_id ?? set.exerciseId
    if (!exerciseId) continue
    const exercise: PkExercise = lookupExercise(exercisesById, exerciseId) ?? {}
    const table = matchTableForExercise(exercise, gender)
    const benchmarkKg = table.thresholds[4]
    const eliteCapKg = table.thresholds[8]
    const kg = Math.max(0, weightToKg(set.weight, set.weight_unit ?? set.weightUnit) ?? 0)
    const reps = Math.max(0, numeric(set.reps))
    let entry = byExercise.get(exerciseId)
    if (!entry) {
      entry = {
        exerciseId,
        name: exercise.name ?? null,
        tableKey: table.key,
        benchmarkKg,
        eliteCapKg,
        estimated1RmKg: 0,
        volumeKg: 0,
        points: 0,
      }
      byExercise.set(exerciseId, entry)
    }
    // Epley estimate, capped at the elite threshold. The 1.5x benchmark ratio
    // clamp below is tighter for every table, so the result is identical to
    // the documented formula.
    const est1Rm = Math.min(kg * (1 + Math.min(reps, 12) / 30), eliteCapKg)
    entry.estimated1RmKg = Math.max(entry.estimated1RmKg, est1Rm)
    entry.volumeKg += kg * reps
    entry.points += 40 * clamp(est1Rm / benchmarkKg, 0, 1.5)
      + 2 * clamp((kg * reps) / benchmarkKg, 0, 20)
  }

  const entries = [...byExercise.values()]
  const exercises: PkScoreExercise[] = entries.map((entry) => ({
    exerciseId: entry.exerciseId,
    name: entry.name,
    tableKey: entry.tableKey,
    benchmarkKg: entry.benchmarkKg,
    estimated1RmKg: round2(entry.estimated1RmKg),
    volumeKg: round2(entry.volumeKg),
    points: round2(entry.points),
  }))
  const rawPoints = entries.reduce((sum, entry) => sum + entry.points, 0)
  const started = Date.parse(session?.startedAt ?? session?.started_at ?? '')
  const completed = Date.parse(session?.completedAt ?? session?.completed_at ?? '')
  const durationMs = Number.isFinite(started) && Number.isFinite(completed) ? Math.max(0, completed - started) : 0
  const durationMin = Math.max(durationMs / 60000, 10)
  const timeFactor = clamp(60 / durationMin, 0.8, 1.25)

  return {
    total: Math.round(rawPoints * timeFactor),
    durationMs,
    timeFactor,
    exercises,
    normalizedVolume: entries.reduce((sum, entry) => sum + entry.volumeKg / entry.benchmarkKg, 0),
  }
}

export const scorePkMatch = ({ participants = [], sessions = {}, exercises = [] }: PkMatchScoreInput = {}): PkMatchScore => {
  const exercisesById = buildExerciseMeta<PkExercise>(exercises)
  const breakdown: Record<string, PkScoreBreakdown> = {}
  const scores: Record<string, number> = {}
  const normalizedVolumes: Record<string, number> = {}
  for (const participant of participants) {
    const userId = participant.user_id ?? participant.userId
    const side = scoreSide({
      // The snapshot decides a finished score, but a match created before the
      // lifter set a gender stores null: fall back to the account value so the
      // right male/female benchmark table is still used.
      gender: participant.gender ?? participant.user_gender ?? null,
      session: sessions[String(userId)],
      exercisesById,
    })
    scores[String(userId)] = side.total
    normalizedVolumes[String(userId)] = side.normalizedVolume
    breakdown[String(userId)] = {
      total: side.total,
      durationMs: side.durationMs,
      totalVolumeKg: round2(side.exercises.reduce((sum, row) => sum + row.volumeKg, 0)),
      timeFactor: Math.round(side.timeFactor * 1000) / 1000,
      exercises: side.exercises,
    }
  }

  const [first, second] = participants.map((participant) => participant.user_id ?? participant.userId)
  let winnerId: string | number | null = null
  let tieBreak: PkTieBreak = 'draw'
  if (first && second) {
    const firstKey = String(first)
    const secondKey = String(second)
    // Compare duration in whole seconds, matching what the result screen shows.
    // Millisecond differences must never decide a match the user sees as tied.
    const firstSeconds = Math.floor(breakdown[firstKey].durationMs / 1000)
    const secondSeconds = Math.floor(breakdown[secondKey].durationMs / 1000)
    if (scores[firstKey] !== scores[secondKey]) {
      winnerId = scores[firstKey] > scores[secondKey] ? first : second
      tieBreak = 'score'
    } else if (firstSeconds !== secondSeconds) {
      winnerId = firstSeconds < secondSeconds ? first : second
      tieBreak = 'duration'
    } else if (normalizedVolumes[firstKey] !== normalizedVolumes[secondKey]) {
      winnerId = normalizedVolumes[firstKey] > normalizedVolumes[secondKey] ? first : second
      tieBreak = 'volume'
    }
  }

  return {
    winnerId,
    scores,
    tieBreak,
    breakdown,
  }
}
