// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button } from "../../atoms/index"
import { DayPickerSheet, DayWheel, RoutineSelect } from "../../molecules/index"
import { buildScheduleChoices, WEEKDAYS } from "./scheduleModel"
import type { useScheduleDrafts } from "./useScheduleDrafts"

// Utils
import { orderedWeekdays, REST_DAY_VALUE, weekdayName } from "../../../lib/schedule"

/** What step 1 of the schedule wizard receives. */
export type ScheduleConfigureStepProps = {
  mode: "fixed" | "rotation"
  locale: string
  isCompact: boolean
  drafts: ReturnType<typeof useScheduleDrafts>
  weekStartsOnDraft: number
  choices: ReturnType<typeof buildScheduleChoices>
  onPickWeekStart: (day: number) => void
  onPickFixedDay: (day: number, value: string | null) => void
  onGoBack: () => void
  onGoNext: () => void
  loopPickerOpen: boolean
  onOpenLoopPicker: () => void
  onCloseLoopPicker: () => void
}

/**
 * Step 1: configure the saved schedule mode. Fixed weeks pick a week start and
 * a routine per day; rotation loops build an ordered day list. Every edit
 * saves immediately — Next only navigates once the save landed.
 */
export const ScheduleConfigureStep = ({
  mode,
  locale,
  isCompact,
  drafts,
  weekStartsOnDraft,
  choices,
  onPickWeekStart,
  onPickFixedDay,
  onGoBack,
  onGoNext,
  loopPickerOpen,
  onOpenLoopPicker,
  onCloseLoopPicker,
}: ScheduleConfigureStepProps) => {
  const { t } = useTranslation()
  const {
    saving,
    error,
    fixedDraft,
    rotationDraft,
    changeEntry,
    addDay,
    removeDay,
    startWeekday,
    pickStartWeekday,
  } = drafts
  const { fixedOptions, rotationOptions, loopDayNote, weekStartDayNote } = choices

  return (
    <>
      {mode === "fixed" ? (
        <div className="account-card">
          <h3 className="account-section-title">{t("schedule.weekStartsOn")}</h3>
          {isCompact ? (
            <DayWheel
              days={WEEKDAYS}
              value={weekStartsOnDraft}
              onChange={onPickWeekStart}
              label={t("schedule.weekStartsOn")}
              locale={locale}
              noteForDay={weekStartDayNote}
              disabled={saving !== null}
            />
          ) : (
            <div className="plan-schedule-days">
              {orderedWeekdays(weekStartsOnDraft).map((day) => {
                const note = weekStartDayNote(day)
                return (
                  <button
                    key={day}
                    type="button"
                    className={`plan-schedule-day${weekStartsOnDraft === day ? " is-active" : ""}`}
                    onClick={() => onPickWeekStart(day)}
                    disabled={saving !== null}
                    aria-pressed={weekStartsOnDraft === day}
                  >
                    {weekdayName(day, locale)}
                    {note && <span className="plan-schedule-day-note"> · {note}</span>}
                  </button>
                )
              })}
            </div>
          )}

          <div className="plan-schedule-editor">
            <h4 className="plan-schedule-editor-title">{t("schedule.fixedTitle")}</h4>
            {orderedWeekdays(weekStartsOnDraft).map((day) => (
              <div key={day} className="plan-schedule-day-row">
                <span className="plan-schedule-day-name">{weekdayName(day, locale)}</span>
                <RoutineSelect
                  value={fixedDraft[String(day)] ?? ""}
                  options={fixedOptions(fixedDraft[String(day)])}
                  onSelect={(value) => onPickFixedDay(day, value)}
                  ariaLabel={t("schedule.dayAria", { day: weekdayName(day, locale) })}
                />
              </div>
            ))}
          </div>
          {error && <p className="account-inline-error">{error}</p>}

          <div className="plan-schedule-step-actions">
            <Button variant="ghost" onClick={onGoBack}>{t("auth.back")}</Button>
            <Button variant="primary" onClick={onGoNext} disabled={saving !== null}>
              {t("auth.next")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="account-card">
          <h3 className="account-section-title">{t("schedule.rotationTitle")}</h3>

          <button
            type="button"
            className="plan-schedule-picker"
            onClick={onOpenLoopPicker}
            disabled={saving !== null}
            aria-haspopup="dialog"
          >
            <span className="plan-schedule-picker-label">{t("schedule.loopStartsOn")}</span>
            <span className="plan-schedule-picker-value">
              {weekdayName(startWeekday, locale)}
              {loopDayNote(startWeekday) && (
                <span className="plan-schedule-day-note"> · {loopDayNote(startWeekday)}</span>
              )}
            </span>
            <span className="plan-schedule-picker-chevron" aria-hidden="true">›</span>
          </button>

          <ol className="plan-schedule-loop">
            {rotationDraft.map((entry, i) => (
              <li key={i} className="plan-schedule-loop-row">
                <span className="plan-schedule-loop-index" aria-hidden="true">{i + 1}</span>
                <RoutineSelect
                  value={entry.type === "workout" ? entry.listId : REST_DAY_VALUE}
                  options={rotationOptions(entry)}
                  onSelect={(value) => changeEntry(i, value)}
                  ariaLabel={t("schedule.entryAria", { step: i + 1 })}
                />
                <Button
                  variant="icon"
                  onClick={() => removeDay(i)}
                  disabled={rotationDraft.length <= 1}
                  aria-label={t("schedule.removeDayAria", { step: i + 1 })}
                >
                  ✕
                </Button>
              </li>
            ))}
          </ol>
          <Button variant="secondary" onClick={addDay} disabled={saving !== null} className="plan-schedule-add-day">
            {t("schedule.addDay")}
          </Button>
          {error && <p className="account-inline-error">{error}</p>}

          <div className="plan-schedule-step-actions">
            <Button variant="ghost" onClick={onGoBack}>{t("auth.back")}</Button>
            <Button variant="primary" onClick={onGoNext} disabled={saving !== null}>
              {t("auth.next")}
            </Button>
          </div>

          {loopPickerOpen && (
            <DayPickerSheet
              label={t("schedule.loopStartsOn")}
              days={WEEKDAYS}
              value={startWeekday}
              onChange={pickStartWeekday}
              onClose={onCloseLoopPicker}
              locale={locale}
              noteForDay={loopDayNote}
            />
          )}
        </div>
      )}
    </>
  )
}
