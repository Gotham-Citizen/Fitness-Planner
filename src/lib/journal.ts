// Pure helpers for the workout journal calendar.
// All date keys are local YYYY-MM-DD so ticks don't shift across timezones.

import { resolveNowMs,trailingCutoffMs } from "./timeWindow"
import { LBS_TO_KG,toKg } from "./units"

// Types
import type { SessionLike } from "../types/workout"

/** Completed sessions grouped by their local date key (YYYY-MM-DD). */
export type SessionDayGroups<S extends SessionLike = SessionLike> = Map<string, S[]>

/** One cell of the month grid. */
export type MonthCell = { date: Date; key: string | null; inMonth: boolean }

export const dateKeyLocal = (input: string | number | Date | null | undefined): string | null => {
  const d = input instanceof Date ? input : new Date(input ?? NaN)
  if (!Number.isFinite(d?.getTime())) return null
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

export const todayKeyLocal = (now: Date = new Date()): string | null => {
  return dateKeyLocal(now)
}

// Only completed sessions earn a tick. Keyed off completedAt (local date).
export const groupCompletedByDate = <S extends SessionLike>(
  sessions: readonly S[] | null | undefined,
): SessionDayGroups<S> => {
  const groups: SessionDayGroups<S> = new Map()
  for (const s of sessions || []) {
    if (!s?.completedAt) continue
    const key = dateKeyLocal(s.completedAt)
    if (!key) continue
    const day = groups.get(key)
    if (day) day.push(s)
    else groups.set(key, [s])
  }
  for (const list of groups.values()) {
    list.sort((a, b) => new Date(b.completedAt as string).getTime() - new Date(a.completedAt as string).getTime())
  }
  return groups
}

// 6x7 Sunday-start grid covering the month. Each cell: { date, key, inMonth }.
export const buildMonthGrid = (year: number, month: number): MonthCell[] => {
  const first = new Date(year, month, 1)
  const lead = first.getDay()
  const cells: MonthCell[] = []
  for (let i = 0; i < 42; i += 1) {
    const date = new Date(year, month, 1 - lead + i)
    // `date` is always valid here: it is built from finite calendar parts.
    cells.push({
      date,
      key: dateKeyLocal(date),
      inMonth: date.getMonth() === month,
    })
  }
  return cells
}

// Sunday-start week key (matches buildMonthGrid): YYYY-MM-DD of the week's Sunday.
export const weekKeyLocal = (input: string | number | Date | null | undefined): string | null => {
  const d = input instanceof Date ? input : new Date(input ?? NaN)
  if (!Number.isFinite(d?.getTime())) return null
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay(), 12, 0, 0, 0)
  return dateKeyLocal(start)
}

// Consecutive trained weeks ending in the current week (or last week if this
// week is rest) — openGym-style week streak.
export const streakWeeks = <S extends SessionLike>(
  groups: SessionDayGroups<S> | null | undefined,
  now: Date = new Date(),
): number => {
  const weeks = new Set<string>()
  for (const key of groups?.keys?.() || []) {
    const wk = weekKeyLocal(new Date(`${key}T12:00:00`))
    if (wk) weeks.add(wk)
  }
  if (weeks.size === 0) return 0
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay(), 12, 0, 0, 0)
  const cursorKey = (): string => dateKeyLocal(cursor) ?? ""
  if (!weeks.has(cursorKey())) cursor.setDate(cursor.getDate() - 7)
  let streak = 0
  while (weeks.has(cursorKey())) {
    streak += 1
    cursor.setDate(cursor.getDate() - 7)
  }
  return streak
}

// openGym-style subtitle inputs: sessions + sets trained in the current week.
export const weekStats = <S extends SessionLike>(
  groups: SessionDayGroups<S> | null | undefined,
  now: Date = new Date(),
) => {
  const currentWeek = weekKeyLocal(now)
  let doneThisWeek = 0
  let setsThisWeek = 0
  let totalSessions = 0
  for (const [key, list] of groups || []) {
    totalSessions += list.length
    if (weekKeyLocal(new Date(`${key}T12:00:00`)) === currentWeek) {
      doneThisWeek += list.length
      for (const s of list) setsThisWeek += (s?.sets || []).length
    }
  }
  return { weekStreak: streakWeeks(groups, now), doneThisWeek, setsThisWeek, totalSessions }
}

// Consecutive trained days ending today (or yesterday when today is a rest
// day). One tick per calendar date, regardless of how many sessions landed.
export const streakDays = <S extends SessionLike>(
  groups: SessionDayGroups<S> | null | undefined,
  now: Date = new Date(),
): number => {
  if (!groups?.has) return 0
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0)
  const cursorKey = (): string => dateKeyLocal(cursor) ?? ""
  if (!groups.has(cursorKey())) cursor.setDate(cursor.getDate() - 1)
  let streak = 0
  while (groups.has(cursorKey())) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

// Distinct calendar dates with at least one completed session.
export const workoutDayTotal = (sessions: readonly SessionLike[] | null | undefined): number =>
  groupCompletedByDate(sessions).size

// Whole local calendar days since the most recent completed workout.
// Null means the user has no completed sessions yet.
export const daysSinceLastWorkout = (
  sessions: readonly SessionLike[] | null | undefined,
  now: Date = new Date(),
): number | null => {
  let lastMs: number | null = null
  for (const session of sessions || []) {
    const ms = session?.completedAt ? new Date(session.completedAt).getTime() : NaN
    if (Number.isFinite(ms) && (lastMs === null || ms > lastMs)) lastMs = ms
  }
  if (lastMs === null) return null
  const last = new Date(lastMs)
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const lastMidnight = new Date(last.getFullYear(), last.getMonth(), last.getDate()).getTime()
  return Math.round((todayMidnight - lastMidnight) / 86400000)
}

// Globally distinct exercises ever logged in completed sessions.
// The same exercise_id counts once no matter how many sessions it appears in.
export const exerciseRecordTotal = (sessions: readonly SessionLike[] | null | undefined): number => {
  const ids = new Set<string | number>()
  for (const s of sessions || []) {
    if (!s?.completedAt) continue
    for (const set of s?.sets || []) {
      if (set?.exercise_id) ids.add(set.exercise_id)
    }
  }
  return ids.size
}

// Snapshot for the streak page: consecutive weeks plus total workout days.
export const streakSnapshotFromSessions = (
  sessions: readonly SessionLike[] | null | undefined,
  now: Date = new Date(),
): { weeks: number; totalDays: number } => {
  const groups = groupCompletedByDate(sessions)
  return { weeks: streakWeeks(groups, now), totalDays: groups.size }
}

export const monthStats = <S extends SessionLike>(
  groups: SessionDayGroups<S>,
  year: number,
  month: number,
) => {
  let trainedDays = 0
  let totalSessions = 0
  let totalSets = 0
  for (const [key, list] of groups) {
    const d = new Date(`${key}T12:00:00`)
    if (d.getFullYear() === year && d.getMonth() === month) {
      trainedDays += 1
      totalSessions += list.length
      for (const s of list) totalSets += (s?.sets || []).length
    }
  }
  return { trainedDays, totalSessions, totalSets, streak: streakDays(groups) }
}

// Trailing-30-day last minus first weigh-in, in the display unit (null when
// fewer than 2 weigh-ins landed in the window).
export const trailing30dWeightDelta = (
  weighIns: readonly { loggedAt?: string | null; weight?: number | string | null; unit?: string | null }[] | null | undefined,
  displayUnit = "kg",
  now: number | string | Date = Date.now(),
): number | null => {
  const nowMs = resolveNowMs(now)
  const cutoff = trailingCutoffMs(nowMs, 30)
  const inWindow: { t: number; raw: number; unit: string }[] = []
  for (const w of weighIns || []) {
    const t = w?.loggedAt ? new Date(w.loggedAt).getTime() : NaN
    if (!Number.isFinite(t) || t <= cutoff) continue
    const raw = typeof w?.weight === "number" ? w.weight : parseFloat(String(w?.weight ?? ""))
    if (!Number.isFinite(raw) || raw <= 0) continue
    inWindow.push({ t, raw, unit: w?.unit || "kg" })
  }
  if (inWindow.length < 2) return null
  inWindow.sort((a, b) => a.t - b.t)
  const toDisplay = (raw: number, unit?: string | null): number => {
    const u = String(unit || "kg").toLowerCase()
    const du = String(displayUnit || "kg").toLowerCase()
    const kg = (u === "lbs" || u === "lb") ? raw * LBS_TO_KG : raw
    const v = (du === "lbs" || du === "lb") ? kg / LBS_TO_KG : kg
    return v
  }
  const delta = toDisplay(inWindow[inWindow.length - 1].raw, inWindow[inWindow.length - 1].unit)
    - toDisplay(inWindow[0].raw, inWindow[0].unit)
  return Math.round(delta * 10) / 10
}

// Exercises progressed in the trailing 30 days vs prior history: higher max
// set weight, higher max single-set reps, or more sets than the preceding 30
// days. Null-weight sets still count via reps/sets (bodyweight moves).
// First-time exercises count.
export const trailing30dProgressedCount = (
  sessions: readonly SessionLike[] | null | undefined,
  now: number | string | Date = Date.now(),
): number => {
  const nowMs = resolveNowMs(now)
  const windowStart = trailingCutoffMs(nowMs, 30)
  const prevStart = trailingCutoffMs(nowMs, 60)
  const numReps = (reps: number | string | null | undefined): number | null => {
    const n = typeof reps === "number" ? reps : parseInt(String(reps ?? ""), 10)
    return Number.isFinite(n) && n > 0 ? n : null
  }
  // Per exercise: { wWin, rWin, nWin, wPrior, rPrior, nPrev }
  type ExerciseProgress = { wWin: number; rWin: number; nWin: number; wPrior: number; rPrior: number; nPrev: number }
  const byExercise = new Map<string | number, ExerciseProgress>()
  const row = (id: string | number): ExerciseProgress => {
    const existing = byExercise.get(id)
    if (existing) return existing
    const created: ExerciseProgress = { wWin: 0, rWin: 0, nWin: 0, wPrior: 0, rPrior: 0, nPrev: 0 }
    byExercise.set(id, created)
    return created
  }
  for (const s of sessions || []) {
    if (!s?.completedAt) continue
    const t = new Date(s.completedAt).getTime()
    if (!Number.isFinite(t) || t > nowMs) continue
    const inWindow = t > windowStart
    const inPrev = t > prevStart && t <= windowStart
    for (const set of s?.sets || []) {
      if (!set?.exercise_id) continue
      const r = row(set.exercise_id)
      const kg = toKg(set.weight, set.weight_unit)
      const reps = numReps(set.reps)
      if (inWindow) {
        r.nWin += 1
        if (kg !== null && kg > 0 && kg > r.wWin) r.wWin = kg
        if (reps !== null && reps > r.rWin) r.rWin = reps
      } else {
        // Prior bests cover everything before the window (prev window + older).
        if (kg !== null && kg > 0 && kg > r.wPrior) r.wPrior = kg
        if (reps !== null && reps > r.rPrior) r.rPrior = reps
        if (inPrev) r.nPrev += 1
      }
    }
  }
  let count = 0
  for (const r of byExercise.values()) {
    if (r.nWin === 0) continue
    if ((r.wWin > 0 && (!(r.wPrior > 0) || r.wWin > r.wPrior))
      || (r.rWin > 0 && (!(r.rPrior > 0) || r.rWin > r.rPrior))
      || r.nWin > r.nPrev) count += 1
  }
  return count
}
