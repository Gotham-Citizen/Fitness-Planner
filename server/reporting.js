import { env } from 'cloudflare:workers'

import db from './db.js'
import { sendMonthlyReport } from './email.js'

export const MONTHLY_REPORT_CRON = '0 1 1 * *'

// The 1st-of-month cron reports on the calendar month that just ended. All
// boundaries are UTC so a retry at any hour produces the same numbers.
export const monthWindow = (scheduledTime) => {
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
const toKg = (weight, unit) => {
  const n = Number(weight)
  if (!Number.isFinite(n)) return 0
  return String(unit || 'kg').toLowerCase() === 'lbs' ? n * KG_PER_LB : n
}

const dayKey = (iso) => (typeof iso === 'string' && iso.length >= 10 ? iso.slice(0, 10) : null)

// Consecutive trained UTC days ending at `end` (or the day before when the
// final day was a rest day) — mirrors streakDays() in src/lib/journal.js.
const streakAt = (allDates, endIso) => {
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

const metForDensity = (density) => (density < 1.5 ? 3.5 : density < 3 ? 5 : 6)

export const buildMonthlyReport = async (userId, window) => {
  const [sessionsResult, setsResult, allDaysResult, weighInsResult, userRow] = await Promise.all([
    env.DB.prepare(
      `SELECT s.id, s.started_at, s.completed_at FROM workout_sessions s
       JOIN workout_lists l ON l.id = s.list_id
       WHERE l.user_id = ? AND s.completed_at >= ? AND s.completed_at < ?
       ORDER BY s.completed_at ASC`,
    ).bind(userId, window.start, window.end).all(),
    env.DB.prepare(
      `SELECT ss.reps, ss.weight, ss.weight_unit FROM workout_session_sets ss
       JOIN workout_sessions s ON s.id = ss.session_id
       JOIN workout_lists l ON l.id = s.list_id
       WHERE l.user_id = ? AND s.completed_at >= ? AND s.completed_at < ?`,
    ).bind(userId, window.start, window.end).all(),
    env.DB.prepare(
      `SELECT s.completed_at FROM workout_sessions s
       JOIN workout_lists l ON l.id = s.list_id
       WHERE l.user_id = ? AND s.completed_at IS NOT NULL`,
    ).bind(userId).all(),
    env.DB.prepare(
      'SELECT weight, unit, logged_at FROM bodyweight_log WHERE user_id = ? AND logged_at >= ? AND logged_at < ? ORDER BY logged_at ASC',
    ).bind(userId, window.start, window.end).all().catch(() => ({ results: [] })),
    env.DB.prepare('SELECT bodyweight, bodyweight_unit FROM users WHERE id = ?').bind(userId).first(),
  ])

  const sessions = sessionsResult.results || []
  const sets = setsResult.results || []
  const trainedDates = new Set()
  let totalMinutes = 0
  for (const session of sessions) {
    const key = dayKey(session.completed_at)
    if (key) trainedDates.add(key)
    const started = new Date(session.started_at).getTime()
    const finished = new Date(session.completed_at).getTime()
    if (Number.isFinite(started) && Number.isFinite(finished) && finished > started) {
      totalMinutes += Math.min(240, (finished - started) / 60000)
    }
  }
  const allDates = new Set((allDaysResult.results || []).map((row) => dayKey(row.completed_at)).filter(Boolean))

  let totalSets = 0
  let totalReps = 0
  let volumeKg = 0
  for (const set of sets) {
    totalSets += 1
    const reps = Number(set.reps) || 0
    totalReps += reps
    if (reps > 0) volumeKg += toKg(set.weight, set.weight_unit) * reps
  }

  const bodyKg = toKg(userRow?.bodyweight, userRow?.bodyweight_unit)
  const density = bodyKg > 0 && totalMinutes > 0 ? volumeKg / totalMinutes / bodyKg : 0
  const kcal = bodyKg > 0 && totalMinutes > 0
    ? Math.round(metForDensity(density) * bodyKg * (totalMinutes / 60))
    : 0

  const weighIns = weighInsResult.results || []
  const first = weighIns[0]
  const last = weighIns[weighIns.length - 1]
  const weightUnit = String(last?.unit || userRow?.bodyweight_unit || 'kg').toLowerCase() === 'lbs' ? 'lbs' : 'kg'
  const displayWeight = (row) => {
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

export const runMonthlyReports = async (envVars, scheduledTime) => {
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
