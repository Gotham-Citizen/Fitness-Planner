// Libraries
import { useTranslation } from "react-i18next"

import { formatLong, formatTime } from "./journalModel"
import { Button } from "../../atoms"

// Utils
import { sessionEffortBadge, summarizeSession } from "../../../lib/index"

import type { Session, WorkoutList } from "../../../types/index"

// Sessions recorded on the selected day, or the pick-a-date / rest-day note.
/** The sessions of the selected day, or the pick-a-date / rest-day note. */
export type JournalDayDetailProps = {
  selectedDateKey: string | null
  daySessions: Session[]
  listById: Map<string, WorkoutList>
  locale: string
  onOpenSession?: (session: Session) => void
  onToday?: () => void
}

export const JournalDayDetail = ({
  selectedDateKey,
  daySessions,
  listById,
  locale,
  onOpenSession,
  onToday,
}: JournalDayDetailProps) => {
  const { t } = useTranslation()

  return (
    <div className="journal-day-detail">
      {!selectedDateKey ? (
        <div className="journal-cal-card">
          <p className="workout-list-empty">{t("journal.pickDate")}</p>
        </div>
      ) : (
        <>
          <div className="journal-day-head">
            <h3 className="journal-day-title">{formatLong(selectedDateKey, locale)}</h3>
            {onToday && (
              <Button
                variant="primary"
                size="detail-small"
                className="journal-today-button"
                onClick={onToday}
              >
                {t("journal.backToToday")}
              </Button>
            )}
          </div>
          {daySessions.length === 0 ? (
            <div className="journal-cal-card">
              <p className="workout-list-empty">{t("journal.noWorkouts", { date: formatLong(selectedDateKey, locale) })}</p>
            </div>
          ) : (
          <ul className="journal-day-list">
            {daySessions.map((s: Session) => {
              const list: WorkoutList = listById.get(s.listId)
                ?? { id: s.listId, name: s.listName || t("common.deletedWorkout"), exercises: [] }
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
          )}
        </>
      )}
    </div>
  )
}
