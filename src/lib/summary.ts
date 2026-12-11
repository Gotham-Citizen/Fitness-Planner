import { buildExerciseMeta, lookupExercise } from "./exerciseIds"
import { KG_TO_LBS, LBS_TO_KG } from "./units"

// Types
import type { Exercise } from "../types/exercise"
import type { SessionLike, SetLike } from "../types/workout"

/** One rung of the "that's about a …" volume ladder. */
type Comparison = { amount: number; slug: string; label: string }

const COMPARISONS_KG: Comparison[] = [
  { amount: 30, slug: "toilet", label: "a toilet (30 kg)" },
  { amount: 50, slug: "washing-machine", label: "a washing machine (50 kg)" },
  { amount: 80, slug: "kangaroo", label: "a kangaroo (80 kg)" },
  { amount: 120, slug: "giant-panda", label: "a giant panda (120 kg)" },
  { amount: 150, slug: "small-motorcycle", label: "a small motorcycle (150 kg)" },
  { amount: 250, slug: "upright-piano", label: "an upright piano (250 kg)" },
  { amount: 400, slug: "horse", label: "a horse (400 kg)" },
  { amount: 500, slug: "grand-piano", label: "a concert grand piano (500 kg)" },
  { amount: 700, slug: "dairy-cow", label: "a dairy cow (700 kg)" },
  { amount: 1000, slug: "small-car", label: "a small car (1,000 kg)" },
  { amount: 1211, slug: "great-white-shark", label: "a great white shark (1,211 kg)" },
  { amount: 2000, slug: "rhinoceros", label: "a rhinoceros (2,000 kg)" },
  { amount: 4000, slug: "african-elephant", label: "an African elephant (4,000 kg)" },
  { amount: 8000, slug: "school-bus", label: "a school bus (8,000 kg)" },
]

const COMPARISONS_LBS: Comparison[] = [
  { amount: 66, slug: "toilet", label: "a toilet (66 lbs)" },
  { amount: 110, slug: "washing-machine", label: "a washing machine (110 lbs)" },
  { amount: 176, slug: "kangaroo", label: "a kangaroo (176 lbs)" },
  { amount: 265, slug: "giant-panda", label: "a giant panda (265 lbs)" },
  { amount: 330, slug: "small-motorcycle", label: "a small motorcycle (330 lbs)" },
  { amount: 550, slug: "upright-piano", label: "an upright piano (550 lbs)" },
  { amount: 880, slug: "horse", label: "a horse (880 lbs)" },
  { amount: 1100, slug: "grand-piano", label: "a concert grand piano (1,100 lbs)" },
  { amount: 1540, slug: "dairy-cow", label: "a dairy cow (1,540 lbs)" },
  { amount: 2200, slug: "small-car", label: "a small car (2,200 lbs)" },
  { amount: 2670, slug: "great-white-shark", label: "a great white shark (2,670 lbs)" },
  { amount: 4400, slug: "rhinoceros", label: "a rhinoceros (4,400 lbs)" },
  { amount: 8800, slug: "african-elephant", label: "an African elephant (8,800 lbs)" },
  { amount: 17600, slug: "school-bus", label: "a school bus (17,600 lbs)" },
]

const weightAs = (
  weight: number | string | null | undefined,
  unit?: string | null,
  target?: string | null,
): number | null => {
  const w = typeof weight === "number" ? weight : parseFloat(String(weight ?? ""))
  if (!Number.isFinite(w)) return null
  const isLbs = String(unit).toLowerCase() === "lbs"
  if (target === "lbs") return isLbs ? w : w * KG_TO_LBS
  return isLbs ? w * LBS_TO_KG : w
}

export const formatDuration = (ms: number, lang?: string): string => {
  if (!Number.isFinite(ms) || ms < 0) return "—"
  const zh = String(lang || "").toLowerCase().startsWith("zh")
  const totalSecs = Math.floor(ms / 1000)
  const h = Math.floor(totalSecs / 3600)
  const m = Math.floor((totalSecs % 3600) / 60)
  const s = totalSecs % 60
  if (h > 0) return zh ? `${h}小时 ${String(m).padStart(2, "0")}分` : `${h}h ${String(m).padStart(2, "0")}m`
  if (m > 0) return zh ? `${m}分 ${String(s).padStart(2, "0")}秒` : `${m}m ${String(s).padStart(2, "0")}s`
  return zh ? `${s}秒` : `${s}s`
}

export const comparisonFor = (volume: number, unit = "kg", labelList: unknown = null) => {
  const isLbs = String(unit).toLowerCase() === "lbs"
  const base = isLbs ? COMPARISONS_LBS : COMPARISONS_KG

  let ladder = base
  if (Array.isArray(labelList)) {
    const titles = labelList as unknown[]
    if (titles.length === base.length) {
      ladder = base.map((entry, i) => ({ ...entry, label: String(titles[i] ?? entry.label) }))
    } else {
      console.error(
        `comparisonFor: label list length ${labelList.length} !== ladder length ${base.length} (unit=${unit}); falling back to built-in labels`,
      )
    }
  }

  if (!Number.isFinite(volume) || volume <= 0) return null
  let best: Comparison | null = null
  for (const entry of ladder) {
    if (volume >= entry.amount) best = entry
    else break
  }
  if (!best) return { ...ladder[0], times: 0 }
  return { ...best, times: Math.max(1, Math.floor(volume / best.amount)) }
}

/** Reads one translated ladder off the labels bag, if it was passed. */
const labelFor = (labels: unknown, unit: "kg" | "lbs"): unknown => {
  if (!labels || typeof labels !== "object") return null
  return (labels as Record<string, unknown>)[unit] ?? null
}

export const summarizeSession = (
  session: SessionLike | null | undefined,
  list: { exercises?: Exercise[] | null } | null | undefined,
  labels: unknown = null,
) => {
  const sets = session?.sets || []
  const byExercise = new Map<string | number, SetLike[]>()
  for (const s of sets) {
    if (!s?.exercise_id) continue
    const group = byExercise.get(s.exercise_id)
    if (group) group.push(s)
    else byExercise.set(s.exercise_id, [s])
  }

  const exerciseMeta = buildExerciseMeta(list?.exercises || [])

  const perExercise = [...byExercise.entries()].map(([exerciseId, exSets]) => {
    let volumeKg = 0
    let volumeLbs = 0
    let totalReps = 0
    let maxKg: number | null = null
    let maxLbs: number | null = null
    for (const s of exSets) {
      const reps = typeof s.reps === "number" ? s.reps : parseInt(String(s.reps ?? ""), 10)
      const kg = weightAs(s.weight, s.weight_unit, "kg")
      const lbs = weightAs(s.weight, s.weight_unit, "lbs")
      if (Number.isFinite(reps) && reps > 0) totalReps += reps
      if (kg !== null) {
        if (maxKg === null || kg > maxKg) maxKg = kg
        if (Number.isFinite(reps) && reps > 0) volumeKg += reps * kg
      }
      if (lbs !== null) {
        if (maxLbs === null || lbs > maxLbs) maxLbs = lbs
        if (Number.isFinite(reps) && reps > 0) volumeLbs += reps * lbs
      }
    }
    const meta: { name?: string } = lookupExercise(exerciseMeta, exerciseId) || {}
    const round1 = (v: number | null): number | null => (v === null ? null : Math.round(v * 10) / 10)
    return {
      exerciseId,
      name: meta.name || "Unknown exercise",
      sets: exSets,
      setCount: exSets.length,
      totalReps,
      volumeKg: Math.round(volumeKg),
      volumeLbs: Math.round(volumeLbs),
      maxKg: round1(maxKg),
      maxLbs: round1(maxLbs),
    }
  })

  const started = session?.startedAt ? new Date(session.startedAt).getTime() : NaN
  const finished = session?.completedAt ? new Date(session.completedAt).getTime() : NaN
  const totalVolumeKg = Math.round(perExercise.reduce((sum, e) => sum + e.volumeKg, 0))
  const totalVolumeLbs = Math.round(perExercise.reduce((sum, e) => sum + e.volumeLbs, 0))

  return {
    perExercise,
    exerciseCount: perExercise.length,
    setCount: sets.length,
    totalVolumeKg,
    totalVolumeLbs,
    durationMs: Number.isFinite(started) && Number.isFinite(finished) ? finished - started : NaN,
    completedAt: session?.completedAt || null,
    comparison: comparisonFor(totalVolumeKg, "kg", labelFor(labels, "kg")),
    comparisonLbs: comparisonFor(totalVolumeLbs, "lbs", labelFor(labels, "lbs")),
  }
}