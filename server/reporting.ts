import { env as workerEnv } from 'cloudflare:workers'

import { kcalForSession } from '../shared/calories.js'
import type { SessionSetLike } from '../shared/calories.js'
import db from './db.js'
import { sendMonthlyReport } from './email.js'
import type { MonthlyReport } from './email.js'

export const MONTHLY_REPORT_CRON = '0 1 1 * *'

/** The bindings and vars the report job reads. */
export interface MonthlyReportEnv {
  DB: D1Database
  MONTHLY_REPORTS?: string
  RESEND_API_KEY?: string
  REPORT_FROM_EMAIL?: string
}

/** The UTC month a report covers. */
export interface MonthWindow {
  start: string
  end: string
  yearMonth: string
}

export type MonthlyReportRunResult =
  | { skipped: 'disabled' | 'unconfigured' }
  | { sent: number; failed: number }

const env = workerEnv as unknown as MonthlyReportEnv

// The 1st-of-month cron reports on the calendar month that just ended. All
// boundaries are UTC so a retry at any hour produces the same numbers.
export const monthWindow = (scheduledTime?: number | null): MonthWindow => {
  const now = new Date(scheduledTime ?? Date.now())
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  return {
    start: start.toISOString(),
    end: end.toISOString(),
    yearMonth: start.toISOString().slice(0, 7),
  }
}

const KG_PER_LB = 0.45359237

const toKg = (weight: unknown, unit: unknown): number => {
  const n = Number(weight)
  if (!Number.isFinite(n)) return 0
  return String(unit || 'kg').toLowerCase() === 'lbs' ? n * KG_PER_LB : n
}

const dayKey = (iso: unknown): string | null =>
  (typeof iso === 'string' && iso.length >= 10 ? iso.slice(0, 10) : null)

// Consecutive trained UTC days ending at `end` (or the day before when the
// final day was a rest day) — mirrors streakDays() in src/lib/journal.js.
const streakAt = (allDates: Set<string>, endIso: string): number => {
  if (!allDates.size) return 0
  const cursor = new Date(endIso)
  cursor.setUTCDate(cursor.getUTCDate() - 1)
  let streak = 0
  while (allDates.has(cursor.toISOString().slice(0, 10))) {
    streak += 1
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }
  return streak
}

interface ReportSessionRow {
  id: string
  started_at: string | null
  completed_at: string | null
}

interface ReportSetRow {
  session_id: string
  reps: number | null
  weight: number | null
  weight_unit: string | null
  category: string | null
  equipment: string | null
  name: string | null
}

interface ReportDayRow {
  completed_at: string | null
}

interface ReportWeighInRow {
  weight: number | null
  unit: string | null
  logged_at: string
}

interface ReportUserRow {
  bodyweight: number | null
  bodyweight_unit: string | null
}

export const buildMonthlyReport = async (userId: string, window: MonthWindow): Promise<MonthlyReport> => {
  const [sessionsResult, setsResult, allDaysResult, weighInsResult, userRow] = await Promise.all([
    env.DB.prepare(
      `SELECT s.id, s.started_at, s.completed_at FROM workout_sessions s
       JOIN workout_lists l ON l.id = s.list_id
       WHERE l.user_id = ? AND s.completed_at >= ? AND s.completed_at < ?
       ORDER BY s.completed_at ASC`,
    ).bind(userId, window.start, window.end).all<ReportSessionRow>(),
    env.DB.prepare(
      `SELECT ss.session_id, ss.reps, ss.weight, ss.weight_unit,
              e.category, e.equipment, e.name
       FROM workout_session_sets ss
       JOIN workout_sessions s ON s.id = ss.session_id
       JOIN workout_lists l ON l.id = s.list_id
       LEFT JOIN exercises e ON e.id = ss.exercise_id
       WHERE l.user_id = ? AND s.completed_at >= ? AND s.completed_at < ?`,
    ).bind(userId, window.start, window.end).all<ReportSetRow>(),
    env.DB.prepare(
      `SELECT s.completed_at FROM workout_sessions s
       JOIN workout_lists l ON l.id = s.list_id
       WHERE l.user_id = ? AND s.completed_at IS NOT NULL`,
    ).bind(userId).all<ReportDayRow>(),
    env.DB.prepare(
      'SELECT weight, unit, logged_at FROM bodyweight_log WHERE user_id = ? AND logged_at >= ? AND logged_at < ? ORDER BY logged_at ASC',
    ).bind(userId, window.start, window.end).all<ReportWeighInRow>()
      .catch((): { results: ReportWeighInRow[] } => ({ results: [] })),
    env.DB.prepare('SELECT bodyweight, bodyweight_unit FROM users WHERE id = ?').bind(userId).first<ReportUserRow>(),
  ])

  const sessions = sessionsResult.results
  const sets = setsResult.results
  const trainedDates = new Set<string>()
  // The calorie model shares each session's duration out over its movements,
  // so it needs the minutes per session, not just the month's total.
  const minutesById = new Map<string, number>()
  let totalMinutes = 0
  for (const session of sessions) {
    const key = dayKey(session.completed_at)
    if (key) trainedDates.add(key)
    const started = new Date(session.started_at ?? 0).getTime()
    const finished = new Date(session.completed_at ?? 0).getTime()
    if (Number.isFinite(started) && Number.isFinite(finished) && finished > started) {
      const minutes = Math.min(240, (finished - started) / 60000)
      totalMinutes += minutes
      minutesById.set(String(session.id), minutes)
    }
  }
  const allDates = new Set(
    allDaysResult.results.map((row) => dayKey(row.completed_at)).filter((key): key is string => key !== null),
  )

  let totalSets = 0
  let totalReps = 0
  let volumeKg = 0
  const setsBySession = new Map<string, SessionSetLike[]>()
  for (const set of sets) {
    totalSets += 1
    const reps = Number(set.reps) || 0
    totalReps += reps
    const setKg = reps > 0 ? toKg(set.weight, set.weight_unit) : 0
    if (reps > 0) volumeKg += setKg * reps
    const key = String(set.session_id)
    if (!setsBySession.has(key)) setsBySession.set(key, [])
    setsBySession.get(key)?.push({
      reps,
      weightKg: setKg,
      category: set.category,
      equipment: set.equipment,
      name: set.name,
    })
  }

  const bodyKg = toKg(userRow?.bodyweight, userRow?.bodyweight_unit)
  // Same model as the workout summary card (shared/calories.js), so the email
  // and the summary agree about the same session.
  const kcal = Math.round(
    [...setsBySession].reduce((sum, [sessionId, sessionSets]) => (
      sum + kcalForSession({
        bodyKg,
        minutes: minutesById.get(sessionId) || 0,
        sets: sessionSets,
      }).kcal
    ), 0),
  )

  const weighIns = weighInsResult.results
  const first = weighIns[0]
  const last = weighIns[weighIns.length - 1]
  const weightUnit = String(last?.unit || userRow?.bodyweight_unit || 'kg').toLowerCase() === 'lbs' ? 'lbs' : 'kg'
  const displayWeight = (row: ReportWeighInRow | undefined): number | null => {
    if (!row) return null
    const kg = toKg(row.weight, row.unit)
    return weightUnit === 'lbs' ? kg / KG_PER_LB : kg
  }
  const firstWeight = displayWeight(first)
  const lastWeight = displayWeight(last)
  const weightDelta = firstWeight !== null && lastWeight !== null ? Math.round((lastWeight - firstWeight) * 10) / 10 : null

  return {
    yearMonth: window.yearMonth,
    sessions: sessions.length,
    trainedDays: trainedDates.size,
    totalSets,
    totalReps,
    volumeKg: Math.round(volumeKg),
    totalMinutes: Math.round(totalMinutes),
    kcal,
    streak: streakAt(allDates, window.end),
    weightStart: firstWeight === null ? null : Math.round(firstWeight * 10) / 10,
    weightEnd: lastWeight === null ? null : Math.round(lastWeight * 10) / 10,
    weightDelta,
    weightUnit,
  }
}

export const runMonthlyReports = async (
  envVars: MonthlyReportEnv,
  scheduledTime?: number,
): Promise<MonthlyReportRunResult> => {
  if (String(envVars.MONTHLY_REPORTS ?? '').toLowerCase() === 'off') {
    return { skipped: 'disabled' }
  }
  const apiKey = envVars.RESEND_API_KEY
  const from = envVars.REPORT_FROM_EMAIL
  if (!apiKey || !from) {
    console.log('Monthly report skipped: RESEND_API_KEY / REPORT_FROM_EMAIL are not configured')
    return { skipped: 'unconfigured' }
  }

  const window = monthWindow(scheduledTime)
  const users = await db.listReportUsers()
  let sent = 0
  let failed = 0
  for (const user of users) {
    if (!user.email || await db.hasMonthlyReport(user.id, window.yearMonth)) continue
    try {
      const report = await buildMonthlyReport(user.id, window)
      await sendMonthlyReport({
        apiKey,
        from,
        to: user.email,
        name: user.name || 'there',
        language: user.language || 'en',
        theme: user.theme,
        yearMonth: window.yearMonth,
        report,
      })
      await db.markMonthlyReportSent(user.id, window.yearMonth)
      sent += 1
    } catch (err) {
      failed += 1
      console.error(`Monthly report failed for user ${user.id}:`, err)
    }
  }
  console.log(`Monthly reports for ${window.yearMonth}: ${sent} sent, ${failed} failed`)
  return { sent, failed }
}
