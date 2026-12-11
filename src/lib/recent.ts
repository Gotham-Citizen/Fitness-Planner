import type { HierarchyCategory } from "./muscles"
import { loadJsonKey } from "./storage"

// Types
import type { SessionLike } from "../types/workout"

/** One entry of the locally stored "recently viewed" log. */
export type ViewedTarget = { category: string; target: string; at: string }

/** A muscle row of the library sidebar's recent lists. */
export type RecentRow = {
  category: string
  target: string
  label: string
  categoryLabel: string
  lastTrainedAt: string | null
  lastViewedAt: string | null
}

const VIEWED_KEY = "recently-viewed-targets"
const MAX_VIEWED = 50

export const loadViewedTargets = (): ViewedTarget[] => {
  return loadJsonKey(VIEWED_KEY, [] as ViewedTarget[], (parsed) => {
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (v): v is ViewedTarget => Boolean(v) && typeof v.category === "string" && typeof v.target === "string" && typeof v.at === "string",
    ).slice(0, MAX_VIEWED)
  })
}

export const appendViewedTarget = (log: unknown, category: string, target: string): ViewedTarget[] => {
  const entry: ViewedTarget = { category, target, at: new Date().toISOString() }
  const existing: ViewedTarget[] = Array.isArray(log) ? (log as ViewedTarget[]) : []
  const next = [entry, ...existing]
    .filter((v, i, arr) => v && typeof v.category === "string" && typeof v.target === "string" && arr.findIndex((o) => o.category === v.category && o.target === v.target) === i)
    .slice(0, MAX_VIEWED)
  try {
    localStorage.setItem(VIEWED_KEY, JSON.stringify(next))
  } catch {
    // storage unavailable — state still updates
  }
  return next
}

const stampOf = (entry: RecentRow): number => {
  const trained = entry.lastTrainedAt ? Date.parse(entry.lastTrainedAt) : 0
  const viewed = entry.lastViewedAt ? Date.parse(entry.lastViewedAt) : 0
  return Math.max(Number.isFinite(trained) ? trained : 0, Number.isFinite(viewed) ? viewed : 0)
}

// Per-muscle recency combining completed training sessions ("trained")
// with locally viewed movements ("viewed"). Muscles with neither end up
// in `unexplored`.
export type BuildRecentRowsArgs = {
  hierarchy?: readonly HierarchyCategory[] | null
  allSessions?: readonly SessionLike[] | null
  viewedLog?: readonly ViewedTarget[] | null
}

export const buildRecentRows = ({
  hierarchy,
  allSessions,
  viewedLog,
}: BuildRecentRowsArgs): { touched: RecentRow[]; unexplored: RecentRow[] } => {
  const targets = new Map<string, RecentRow>()
  const byExercise = new Map<string | number, string>()
  for (const part of hierarchy || []) {
    for (const t of part.targets || []) {
      targets.set(`${part.name}|||${t.name}`, {
        category: part.name,
        target: t.name,
        label: t.label,
        categoryLabel: part.label,
        lastTrainedAt: null,
        lastViewedAt: null,
      })
      for (const ex of t.exercises || []) byExercise.set(ex.id, `${part.name}|||${t.name}`)
    }
  }

  for (const session of allSessions || []) {
    if (!session || !session.completedAt) continue
    const at = session.completedAt || session.startedAt
    if (!at) continue
    for (const set of session.sets || []) {
      const id = set?.exercise_id || set?.exerciseId
      if (!id) continue
      const targetKey = byExercise.get(id)
      if (!targetKey) continue
      const entry = targets.get(targetKey)
      if (entry && (!entry.lastTrainedAt || at > entry.lastTrainedAt)) entry.lastTrainedAt = at
    }
  }

  for (const v of viewedLog || []) {
    const entry = targets.get(`${v.category}|||${v.target}`)
    if (entry && v.at && (!entry.lastViewedAt || v.at > entry.lastViewedAt)) entry.lastViewedAt = v.at
  }

  const touched: RecentRow[] = []
  const unexplored: RecentRow[] = []
  for (const entry of targets.values()) {
    if (entry.lastTrainedAt || entry.lastViewedAt) touched.push(entry)
    else unexplored.push(entry)
  }
  touched.sort((a, b) => stampOf(b) - stampOf(a))
  unexplored.sort((a, b) => a.label.localeCompare(b.label))
  return { touched, unexplored }
}
