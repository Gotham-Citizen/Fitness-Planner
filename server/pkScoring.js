// Server-authoritative PK scoring. All inputs come from stored workout
// sessions; the client never sends scores. Shared rank tables live in src/lib
// (pure data helpers, no React) so benchmarks stay in sync with the UI.

import { matchTableForExercise, weightToKg } from '../src/lib/ranks.js'

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

const numeric = (value) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

const round2 = (value) => Math.round(value * 100) / 100

const scoreSide = ({ gender, session, exercisesById }) => {
  const byExercise = new Map()
  for (const set of session?.sets || []) {
    const exerciseId = set.exercise_id ?? set.exerciseId
    if (!exerciseId) continue
    const exercise = exercisesById.get(exerciseId) ?? {}
    const table = matchTableForExercise(exercise, gender)
    const benchmarkKg = table.thresholds[4]
    const eliteCapKg = table.thresholds[8]
    const kg = Math.max(0, weightToKg(set.weight, set.weight_unit ?? set.weightUnit) ?? 0)
    const reps = Math.max(0, numeric(set.reps))
    if (!byExercise.has(exerciseId)) {
      byExercise.set(exerciseId, {
        exerciseId,
        name: exercise.name ?? null,
        tableKey: table.key,
        benchmarkKg,
        eliteCapKg,
        estimated1RmKg: 0,
        volumeKg: 0,
        points: 0,
      })
    }
    const entry = byExercise.get(exerciseId)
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
  const exercises = entries.map((entry) => ({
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

export const scorePkMatch = ({ participants = [], sessions = {}, exercises = [] }) => {
  const exercisesById = new Map(exercises.map((exercise) => [String(exercise.id), exercise]))
  const breakdown = {}
  const scores = {}
  const normalizedVolumes = {}
  for (const participant of participants) {
    const userId = participant.user_id ?? participant.userId
    const side = scoreSide({
      // The snapshot decides a finished score, but a match created before the
      // lifter set a gender stores null: fall back to the account value so the
      // right male/female benchmark table is still used.
      gender: participant.gender ?? participant.user_gender ?? null,
      session: sessions[userId],
      exercisesById,
    })
    scores[userId] = side.total
    normalizedVolumes[userId] = side.normalizedVolume
    breakdown[userId] = {
      total: side.total,
      durationMs: side.durationMs,
      totalVolumeKg: round2(side.exercises.reduce((sum, row) => sum + row.volumeKg, 0)),
      timeFactor: Math.round(side.timeFactor * 1000) / 1000,
      exercises: side.exercises,
    }
  }

  const [first, second] = participants.map((participant) => participant.user_id ?? participant.userId)
  let winnerId = null
  let tieBreak = 'draw'
  if (first && second) {
    if (scores[first] !== scores[second]) {
      winnerId = scores[first] > scores[second] ? first : second
      tieBreak = 'score'
    } else if (breakdown[first].durationMs !== breakdown[second].durationMs) {
      winnerId = breakdown[first].durationMs < breakdown[second].durationMs ? first : second
      tieBreak = 'duration'
    } else if (normalizedVolumes[first] !== normalizedVolumes[second]) {
      winnerId = normalizedVolumes[first] > normalizedVolumes[second] ? first : second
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
