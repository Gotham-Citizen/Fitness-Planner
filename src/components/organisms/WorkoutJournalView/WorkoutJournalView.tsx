// React
import { useMemo, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import { useCountUp } from "../../../hooks/index"

// Components
import { Button, StaggeredEntry } from "../../atoms/index"
import { JournalCalendarCard } from "./JournalCalendarCard"
import { JournalDayDetail } from "./JournalDayDetail"
import { WEEKDAY_SEED_SUNDAY } from "./journalModel"
import { JournalTiles } from "./JournalTiles"
import { PersonalRecordsCard } from "../PersonalRecordsCard/PersonalRecordsCard"

// Utils
import { buildMonthGrid, groupCompletedByDate, todayKeyLocal, trailing30dProgressedCount, trailing30dWeightDelta, weekStats } from "../../../lib/journal"
import { localeFromI18n } from "../../../utils/locale"

// Styles
import type { Exercise } from "../../../types/exercise"
import type { Session, WeighIn, WeightUnit, WorkoutList } from "../../../types/workout"

// Styles
import "./WorkoutJournalView.css"

/** What the journal page receives from the workouts page. */
export type WorkoutJournalViewProps = {
  sessions: Session[]
  workoutLists: WorkoutList[]
  exercises: Exercise[]
  exerciseTotal?: number
  filterListId: string | null
  onFilterChange: (listId: string) => void
  selectedDateKey: string | null
  onSelectDate?: (dateKey: string) => void
  onOpenSession?: (session: Session) => void
  onOpenHistory?: () => void
  onOpenPersonalRecords?: () => void
  onOpenStreak?: () => void
  loading: boolean
  weighIns: WeighIn[] | null
  weightUnit?: WeightUnit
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
}: WorkoutJournalViewProps) => {
  const { t, i18n } = useTranslation()
  const locale = localeFromI18n(i18n)
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())
  const todayKey = todayKeyLocal(now)

  const listById = useMemo(() => new Map((workoutLists || []).map((l: WorkoutList) => [l.id, l])), [workoutLists])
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

  const goMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1)
    setYear(d.getFullYear())
    setMonth(d.getMonth())
  }

  const goToday = () => {
    const d = new Date()
    setYear(d.getFullYear())
    setMonth(d.getMonth())
    const key = todayKeyLocal(d)
    if (key) onSelectDate?.(key)
  }

  return (
    <section className="journal-view">
      <div className="journal-header">
        <h2 className="workouts-title journal-title">{t("journal.title")}</h2>
      </div>

      <JournalTiles
        setsCount={setsCount}
        doneCount={doneCount}
        delta30={delta30}
        deltaCount={deltaCount}
        progressedCount={progressedCount}
        weightUnit={weightUnit}
      />

      <StaggeredEntry index={1} step={50}>
        <JournalCalendarCard
          monthLabel={monthLabel}
          weekdays={weekdays}
          cells={cells}
          groups={groups}
          loading={loading}
          todayKey={todayKey}
          selectedDateKey={selectedDateKey}
          onSelectDate={onSelectDate}
          filterListId={filterListId}
          onFilterChange={onFilterChange}
          workoutLists={workoutLists}
          onPrevMonth={() => goMonth(-1)}
          onNextMonth={() => goMonth(1)}
          onToday={goToday}
          locale={locale}
        />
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
        <JournalDayDetail
          selectedDateKey={selectedDateKey}
          daySessions={daySessions}
          listById={listById}
          locale={locale}
          onOpenSession={onOpenSession}
        />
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
