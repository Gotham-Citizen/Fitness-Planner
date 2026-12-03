import { useMemo, useState } from "react"

import { useTranslation } from "react-i18next"

// Hooks
import { useCountUp } from "../../../hooks/index.js"

import { Button, StaggeredEntry } from "../../atoms/index.js"
import { PersonalRecordsCard } from "../PersonalRecordsCard/PersonalRecordsCard.jsx"

import { sessionEffortBadge } from "../../../lib/effort.js"
import { buildMonthGrid, groupCompletedByDate, todayKeyLocal,trailing30dProgressedCount, trailing30dWeightDelta, weekStats } from "../../../lib/journal.js"
import { summarizeSession } from "../../../lib/summary.js"
import { localeFromI18n } from "../../../utils/locale.js"

import "./WorkoutJournalView.css"

const WEEKDAY_SEED_SUNDAY = new Date(2024, 0, 7, 12, 0, 0)

// Counters land on one decimal; values arrive from the journal already rounded.
const round1 = (v) => Math.round(v * 10) / 10

// Tile header icons (24x24). sets/weight/progressed are stroke-based paths
// vendored from openGym's frontend/src/components/Icon.jsx (AGPL-3.0, by
// DuarteSantos8); workouts is a filled rotated dumbbell authored in
// 500x500 space (scaled 24/500).
const TILE_ICONS = {
  sets: (
    <>
      <circle cx="12" cy="5.2" r="2" />
      <path d="M12 8.4v5.6M12 14 9.2 20.5M12 14l2.8 6.5M8 10.6h8M5.4 9.1v3M18.6 9.1v3" />
    </>
  ),
  workouts: (
    <g
      fill="currentColor"
      stroke="none"
      transform="scale(0.048) rotate(-45 250 250)"
    >
      {/* Center bar / handle */}
      <rect x="163.0" y="235" width="174.0" height="30" rx="15" ry="15" />
      {/* Inner plates */}
      <rect x="163.0" y="160" width="36" height="180" rx="18" ry="18" />
      <rect x="301.0" y="160" width="36" height="180" rx="18" ry="18" />
      {/* Outer plates */}
      <rect x="118.0" y="185" width="40" height="130" rx="18" ry="18" />
      <rect x="342.0" y="185" width="40" height="130" rx="18" ry="18" />
      {/* End caps */}
      <rect x="93.0" y="225" width="20" height="50" rx="10" ry="10" />
      <rect x="387.0" y="225" width="20" height="50" rx="10" ry="10" />
    </g>
  ),
  weight: (
    <>
      <rect x="3.4" y="4.4" width="17.2" height="16.2" rx="3.4" />
      <path d="M8.3 9.2a3.9 3.9 0 0 1 7.4 0" />
      <path d="M12 9.2v2.5M8.9 16.2h6.2" />
    </>
  ),
  progressed: (
    <path d="M3.6 20.2V4.4M3.6 20.2h16.8M6.4 16.4l3.9-4.8 3.1 2.7 5.2-6.6" />
  ),
}

const TileIcon = ({ name }) => {
  return (
    <svg
      className="icn"
      data-icon={name}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {TILE_ICONS[name]}
    </svg>
  )
}

const formatTime = (iso, locale) => {
  if (!iso) return ""
  return new Date(iso).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })
}

const formatLong = (key, locale) => {
  if (!key) return ""
  return new Date(`${key}T12:00:00`).toLocaleDateString(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  })
}

export const WorkoutJournalView = ({
  sessions,
  workoutLists,
  exercises,
  exerciseTotal = 0,
  filterListId,
  onFilterChange,
  selectedDateKey,
  onSelectDate,
  onOpenSession,
  onOpenHistory,
  // 👇 new: navigate to the full personal-records page
  onOpenPersonalRecords,
  onOpenStreak,
  loading,
  weighIns,
  weightUnit = "kg",
}) => {
  const { t, i18n } = useTranslation()
  const locale = localeFromI18n(i18n)
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())
  const todayKey = todayKeyLocal(now)

  const listById = useMemo(() => new Map((workoutLists || []).map((l) => [l.id, l])), [workoutLists])
  const groups = useMemo(() => groupCompletedByDate(sessions), [sessions])
  const cells = useMemo(() => buildMonthGrid(year, month), [year, month])
  const week = useMemo(() => weekStats(groups), [groups])
  const delta30 = useMemo(() => trailing30dWeightDelta(weighIns, weightUnit), [weighIns, weightUnit])
  const progressed = useMemo(() => trailing30dProgressedCount(sessions), [sessions])

  // Data awakening: the four tiles' metrics climb from 0, one after another.
  const setsCount = useCountUp(week.setsThisWeek, { duration: 760, delay: 120 })
  const doneCount = useCountUp(week.doneThisWeek, { duration: 760, delay: 200 })
  const deltaCount = useCountUp(delta30 ?? 0, { duration: 760, delay: 280 })
  const progressedCount = useCountUp(progressed, { duration: 760, delay: 360 })
  const weekdays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date(WEEKDAY_SEED_SUNDAY)
        d.setDate(WEEKDAY_SEED_SUNDAY.getDate() + i)
        return d.toLocaleDateString(locale, { weekday: "short" })
      }),
    [locale],
  )
  const daySessions = selectedDateKey ? groups.get(selectedDateKey) || [] : []

  const monthLabel = new Date(year, month, 1).toLocaleDateString(locale, {
    month: "long",
    year: "numeric",
  })

  const goMonth = (delta) => {
    const d = new Date(year, month + delta, 1)
    setYear(d.getFullYear())
    setMonth(d.getMonth())
  }

  const goToday = () => {
    const t = new Date()
    setYear(t.getFullYear())
    setMonth(t.getMonth())
    onSelectDate?.(todayKeyLocal(t))
  }

  return (
    <section className="journal-view">
      <div className="journal-header">
        <h2 className="workouts-title journal-title">{t("journal.title")}</h2>
      </div>

      <StaggeredEntry index={0} step={50}>
      <div className="journal-tiles" role="status">
        <div className="journal-cal-card journal-tile">
          <span className="journal-tile-top"><TileIcon name="sets" /><span>{t("journal.sets")}</span></span>
          <span className="journal-tile-value">{Math.round(setsCount)}</span>
          <span className="journal-tile-sub">{t("journal.setsWeek")}</span>
        </div>
        <div className="journal-cal-card journal-tile">
          <span className="journal-tile-top"><TileIcon name="workouts" /><span>{t("journal.workouts")}</span></span>
          <span className="journal-tile-value">{Math.round(doneCount)}</span>
          <span className="journal-tile-sub">{t("journal.workoutsWeek")}</span>
        </div>
        <div className="journal-cal-card journal-tile">
          <span className="journal-tile-top"><TileIcon name="weight" /><span>{t("journal.bodyWeight")}</span></span>
          <span className="journal-tile-value">{delta30 === null ? "—" : `${deltaCount > 0 ? "+" : ""}${round1(deltaCount)} ${weightUnit}`}</span>
          <span className="journal-tile-sub">{t("journal.in30d")}</span>
        </div>
        <div className="journal-cal-card journal-tile">
          <span className="journal-tile-top"><TileIcon name="progressed" /><span>{t("journal.progressed")}</span></span>
          <span className="journal-tile-value">{Math.round(progressedCount)}</span>
          <span className="journal-tile-sub">{t("journal.progressedSub")}</span>
        </div>
      </div>
      </StaggeredEntry>

      <StaggeredEntry index={1} step={50}>
      <div className="journal-cal-card journal-calendar-card">
        <div className="journal-cal-nav">
          <span className="journal-month-label">{monthLabel}</span>
          <div className="journal-cal-nav-actions">
            <Button variant="ghost" size="rest-small" onClick={() => goMonth(-1)} aria-label={t("journal.prevMonth")}>
              &larr;
            </Button>
            <label className="journal-filter">
              <span className="journal-filter-label">{t("journal.workoutFilter")}</span>
              <select
                className="rest-sound journal-filter-select"
                value={filterListId}
                onChange={(e) => onFilterChange?.(e.target.value)}
                aria-label={t("journal.workoutFilterAria")}
              >
                <option value="all">{t("journal.allWorkouts")}</option>
                {(workoutLists || []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <Button variant="ghost" size="rest-small" onClick={goToday}>
              {t("journal.today")}
            </Button>
            <Button variant="ghost" size="rest-small" onClick={() => goMonth(1)} aria-label={t("journal.nextMonth")}>
              &rarr;
            </Button>
          </div>
        </div>
        <div className="journal-weekdays" aria-hidden="true">
          {weekdays.map((d, i) => (
            <span key={i} className="journal-weekday">{d}</span>
          ))}
        </div>
        {loading ? (
          <div className="loading journal-loading">
            <span className="spinner" aria-hidden="true"></span> {t("journal.loading")}
          </div>
        ) : (
          <div className="journal-grid" role="grid" aria-label={t("journal.calendarFor", { month: monthLabel })}>
            {cells.map((cell) => {
              const daySessions = groups.get(cell.key) || []
              const has = daySessions.length > 0
              return (
                <button
                  key={cell.key}
                  type="button"
                  role="gridcell"
                  disabled={!has}
                  onClick={() => onSelectDate?.(cell.key)}
                  className={[
                    "journal-day",
                    cell.inMonth ? "" : "is-other-month",
                    cell.key === todayKey ? "is-today" : "",
                    cell.key === selectedDateKey ? "is-selected" : "",
                    has ? "has-workout" : "",
                  ].join(" ")}
                  aria-label={`${formatLong(cell.key, locale)}${has ? `, ${t("journal.sessionsOn", { count: daySessions.length })}` : `, ${t("journal.restDay")}`}`}
                  aria-pressed={cell.key === selectedDateKey}
                  title={has ? t("journal.sessionsOn", { count: daySessions.length }) : undefined}
                >
                  <span className="journal-day-num">{cell.date.getDate()}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>
      </StaggeredEntry>

      <StaggeredEntry index={2} step={50}>
      <div className="journal-cal-card journal-streak-card" role="status">
        <div className="journal-streak-main">
          <span className="journal-streak-icon" aria-hidden="true">🔥</span>
          <div>
            <div className="journal-streak-title">{t("journal.weekStreak", { count: week.weekStreak })}</div>
            <div className="journal-streak-sub">
              {t("journal.streakSubWeek", { count: week.doneThisWeek })}
              {" · "}
              {t("journal.streakSubTotal", { count: exerciseTotal })}
            </div>
          </div>
        </div>
        <Button variant="primary" size="detail-small" onClick={() => onOpenStreak?.()}>
          {t("journal.streakViewMore")}
        </Button>
      </div>
      </StaggeredEntry>

      <StaggeredEntry index={3} step={50}>
      <div className="journal-day-detail">
        {!selectedDateKey ? (
          <div className="journal-cal-card">
            <p className="workout-list-empty">{t("journal.pickDate")}</p>
          </div>
        ) : daySessions.length === 0 ? (
          <div className="journal-cal-card">
            <p className="workout-list-empty">{t("journal.noWorkouts", { date: formatLong(selectedDateKey, locale) })}</p>
          </div>
        ) : (
          <>
            <h3 className="journal-day-title">{formatLong(selectedDateKey, locale)}</h3>
            <ul className="journal-day-list">
              {daySessions.map((s) => {
                const list = listById.get(s.listId) || { name: s.listName || t("common.deletedWorkout"), exercises: [] }
                const summary = summarizeSession(s, list)
                const effort = sessionEffortBadge(s.sets)
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      className="journal-session-card"
                      onClick={() => onOpenSession?.(s)}
                    >
                      <span className="journal-session-main">
                        <span className="journal-session-name">{list.name}</span>
                        <span className="journal-session-meta">
                          {formatTime(s.completedAt, locale)} · {t("history.exerciseCount", { count: summary.exerciseCount })} · {t("history.setCount", { count: summary.setCount })}
                          {summary.totalVolumeKg > 0 ? ` · ${summary.totalVolumeKg.toLocaleString(locale)} kg` : ""}
                          {effort ? ` · ${t("journal.effortAvg", { scale: effort.scale, v: effort.avg, n: effort.rated })}` : ""}
                        </span>
                      </span>
                      <span className="journal-session-open" aria-hidden="true">&rarr;</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>
      </StaggeredEntry>

      <StaggeredEntry index={4} step={50}>
      <PersonalRecordsCard
        sessions={sessions}
        exercises={exercises}
        onViewMore={onOpenPersonalRecords}
      />
      </StaggeredEntry>

      <StaggeredEntry index={5} step={50}>
      <div className="balance-card balance-open-card journal-history-card">
        <div className="balance-open-text">
          <h3>{t("journal.workoutHistory")}</h3>
          <p className="panel-subtitle">{t("journal.workoutHistorySub")}</p>
        </div>
        <Button variant="primary" size="detail-small" onClick={() => onOpenHistory?.()}>
          {t("journal.historyAction")}
        </Button>
      </div>
      </StaggeredEntry>
    </section>
  )
}