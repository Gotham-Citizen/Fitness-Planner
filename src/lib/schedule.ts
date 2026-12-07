// Plan & schedule helpers — resolve the user's saved plan into today's
// entry and provide weekday labels/order for the editor and home card.
//
// Schedule shape (server-normalized, see normalizeSchedule in server/db.ts):
//   fixed:    { mode:'fixed', weekStartsOn, fixed: { '0'..'6': listId } }
//   rotation: { mode:'rotation', weekStartsOn, rotation: [entry...],
//               rotationStartedAt: 'YYYY-MM-DD' }
// Entries: { type:'workout', listId } | { type:'rest' }.
import { appLocale } from "../utils/locale"

// 2023-01-01 is a Sunday — offset by weekday for stable Intl labels.
const SUNDAY_ANCHOR = new Date(2023, 0, 1)

/** One slot of the saved plan. */
export type ScheduleEntry = { type: "workout"; listId: string } | { type: "rest" }

/** The server-normalized plan the schedule helpers read. */
export type Schedule = {
  /** Which editor produced it; only one of the two payloads is filled. */
  mode: "fixed" | "rotation"
  weekStartsOn?: number
  /** Fixed weeks: weekday key -> list id. */
  fixed?: Record<string, string | null | undefined>
  /** Rotation loops: the ordered cycle. */
  rotation?: readonly ScheduleEntry[]
  rotationStartedAt?: string
}

export const weekdayName = (weekday: number, locale = "en"): string =>
  new Intl.DateTimeFormat(appLocale(locale), { weekday: "long" })
    .format(new Date(SUNDAY_ANCHOR.getTime() + weekday * 86400000))

// Weekdays in display order, starting from the user's chosen week start.
export const orderedWeekdays = (weekStartsOn?: number | null): number[] => {
  const start = typeof weekStartsOn === "number" && Number.isInteger(weekStartsOn)
    && weekStartsOn >= 0 && weekStartsOn <= 6
    ? weekStartsOn
    : 0
  return Array.from({ length: 7 }, (_, i) => (start + i) % 7)
}

// Sentinel <select> value for a rest-day row in the rotation loop.
export const REST_DAY_VALUE = "__rest"

// Weekday (0-6) of a stored YYYY-MM-DD, read as a *local* calendar date so a
// UTC parse can never shift it to the previous day. Null when unparseable.
export const weekdayFromISODate = (iso?: string | null): number | null => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ""))
  if (!parts) return null
  const d = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
  return Number.isNaN(d.getTime()) ? null : d.getDay()
}

// Local YYYY-MM-DD of the next occurrence of `weekday`, on or after today.
export const nextOccurrenceISO = (weekday?: number | string | null, now: Date = new Date()): string => {
  const day = Number.isInteger(Number(weekday)) && Number(weekday) >= 0 && Number(weekday) <= 6
    ? Number(weekday)
    : 0
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + ((day - d.getDay() + 7) % 7))
  const pad = (n: number): string => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// Local calendar date (no time component) as epoch ms.
const dateOnlyMs = (date: Date): number => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

// Today's entry for the saved schedule. Returns:
//   { type: "workout", listId } | { type: "rest" } | null (no schedule/loop).
export const todayEntry = (
  schedule: Schedule | null | undefined,
  now: Date = new Date(),
): ScheduleEntry | null => {
  if (!schedule || typeof schedule !== "object") return null
  if (schedule.mode === "fixed") {
    const listId = schedule.fixed?.[String(now.getDay())]
    return listId ? { type: "workout", listId } : { type: "rest" }
  }
  if (schedule.mode === "rotation") {
    const entries = Array.isArray(schedule.rotation) ? schedule.rotation : []
    if (entries.length === 0) return null
    const started = Date.parse(`${schedule.rotationStartedAt}T00:00:00`)
    if (Number.isNaN(started)) return null
    // Round the day delta so DST shifts never off-by-one the loop position.
    const dayDelta = Math.round((dateOnlyMs(now) - started) / 86400000)
    const entry = entries[((dayDelta % entries.length) + entries.length) % entries.length]
    return entry || null
  }
  return null
}

// First configured workout in a schedule, before applying today's position.
// Fixed schedules follow the user's chosen week start; rotation schedules
// follow the stored loop order. Rest/blank slots and deleted lists are skipped.
export const firstScheduledWorkout = <L extends { id: string }>(
  schedule: Schedule | null | undefined,
  workoutLists: readonly L[] = [],
): L | null => {
  if (!schedule || typeof schedule !== "object") return null
  const lists = Array.isArray(workoutLists) ? workoutLists : []
  const findList = (listId?: string | null): L | null =>
    (listId ? lists.find((list) => list?.id === listId) ?? null : null)

  if (schedule.mode === "fixed") {
    for (const weekday of orderedWeekdays(schedule.weekStartsOn)) {
      const list = findList(schedule.fixed?.[String(weekday)])
      if (list) return list
    }
    return null
  }

  if (schedule.mode === "rotation") {
    const entries = Array.isArray(schedule.rotation) ? schedule.rotation : []
    for (const entry of entries) {
      const list = entry?.type === "workout" ? findList(entry.listId) : null
      if (list) return list
    }
  }

  return null
}
