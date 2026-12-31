// Libraries
import { useTranslation } from "react-i18next"

import { formatLong } from "./journalModel"
// Components
import { Button } from "../../atoms"
import { RoutineSelect } from "../../molecules"

import type { MonthCell, SessionDayGroups } from "../../../lib/index"

import type { Session, WorkoutList } from "../../../types/index"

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
  locale,
}: JournalCalendarCardProps) => {
  const { t } = useTranslation()

  return (
    <div className="journal-cal-card journal-calendar-card">
      <div className="journal-cal-nav">
        <div className="journal-cal-head">
          <Button variant="ghost" size="rest-small" className="journal-cal-arrow" onClick={onPrevMonth} aria-label={t("journal.prevMonth")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"></path></svg>
          </Button>
          <span className="journal-month-label">{monthLabel}</span>
          <Button variant="ghost" size="rest-small" className="journal-cal-arrow" onClick={onNextMonth} aria-label={t("journal.nextMonth")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg>
          </Button>
        </div>
        <div className="journal-filter">
          <RoutineSelect
            className="journal-filter-select"
            value={filterListId ?? "all"}
            options={[
              { value: "all", label: t("journal.allWorkouts") },
              ...(workoutLists || []).map((l: WorkoutList) => ({ value: l.id, label: l.name })),
            ]}
            onSelect={onFilterChange}
            ariaLabel={t("journal.workoutFilterAria")}
            showIcons={false}
          />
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
