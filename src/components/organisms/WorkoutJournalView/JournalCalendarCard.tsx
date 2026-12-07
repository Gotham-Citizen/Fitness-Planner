// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button } from "../../atoms/index"
import { formatLong } from "./journalModel"

import type { MonthCell, SessionDayGroups } from "../../../lib/journal"

import type { Session, WorkoutList } from "../../../types/workout"

/** What the journal calendar card receives. */
export type JournalCalendarCardProps = {
  monthLabel: string
  weekdays: string[]
  cells: MonthCell[]
  groups: SessionDayGroups<Session>
  loading: boolean
  todayKey: string | null
  selectedDateKey: string | null
  onSelectDate?: (dateKey: string) => void
  filterListId: string | null
  onFilterChange?: (listId: string) => void
  workoutLists?: WorkoutList[] | null
  onPrevMonth: () => void
  onNextMonth: () => void
  onToday: () => void
  locale: string
}

// Month grid with the workout filter and today/prev/next controls.
export const JournalCalendarCard = ({
  monthLabel,
  weekdays,
  cells,
  groups,
  loading,
  todayKey,
  selectedDateKey,
  onSelectDate,
  filterListId,
  onFilterChange,
  workoutLists,
  onPrevMonth,
  onNextMonth,
  onToday,
  locale,
}: JournalCalendarCardProps) => {
  const { t } = useTranslation()

  return (
    <div className="journal-cal-card journal-calendar-card">
      <div className="journal-cal-nav">
        <span className="journal-month-label">{monthLabel}</span>
        <div className="journal-cal-nav-actions">
          <Button variant="ghost" size="rest-small" onClick={onPrevMonth} aria-label={t("journal.prevMonth")}>
            &larr;
          </Button>
          <label className="journal-filter">
            <span className="journal-filter-label">{t("journal.workoutFilter")}</span>
            <select
              className="rest-sound journal-filter-select"
              value={filterListId ?? "all"}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onFilterChange?.(e.target.value)}
              aria-label={t("journal.workoutFilterAria")}
            >
              <option value="all">{t("journal.allWorkouts")}</option>
              {(workoutLists || []).map((l: WorkoutList) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <Button variant="ghost" size="rest-small" onClick={onToday}>
            {t("journal.today")}
          </Button>
          <Button variant="ghost" size="rest-small" onClick={onNextMonth} aria-label={t("journal.nextMonth")}>
            &rarr;
          </Button>
        </div>
      </div>
      <div className="journal-weekdays" aria-hidden="true">
        {weekdays.map((d: string, i: number) => (
          <span key={i} className="journal-weekday">{d}</span>
        ))}
      </div>
      {loading ? (
        <div className="loading journal-loading">
          <span className="spinner" aria-hidden="true"></span> {t("journal.loading")}
        </div>
      ) : (
        <div className="journal-grid" role="grid" aria-label={t("journal.calendarFor", { month: monthLabel })}>
          {cells.map((cell: MonthCell) => {
            // Cells outside the month have no key and are never clickable.
            const key = cell.key ?? ""
            const daySessions = groups.get(key) || []
            const has = daySessions.length > 0
            return (
              <button
                key={cell.key}
                type="button"
                role="gridcell"
                disabled={!has}
                onClick={() => onSelectDate?.(key)}
                className={[
                  "journal-day",
                  cell.inMonth ? "" : "is-other-month",
                  cell.key === todayKey ? "is-today" : "",
                  cell.key === selectedDateKey ? "is-selected" : "",
                  has ? "has-workout" : "",
                ].join(" ")}
                aria-label={`${formatLong(key, locale)}${has ? `, ${t("journal.sessionsOn", { count: daySessions.length })}` : `, ${t("journal.restDay")}`}`}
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
  )
}
