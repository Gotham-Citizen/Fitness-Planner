// React
import { useEffect, useMemo, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import { useMediaQuery } from "../../../hooks/index"

// Components
import { Button } from "../../atoms/index"
import { ScheduleConfigureStep } from "./ScheduleConfigureStep"
import { buildScheduleChoices, STEP_CONFIGURE, STEP_COUNT, STEP_PREVIEW } from "./scheduleModel"
import { SchedulePreviewStep } from "./SchedulePreviewStep"
import { ScheduleStepTracker } from "./ScheduleStepTracker"
import type { ProfileUpdater } from "./useScheduleDrafts"
import { useScheduleDrafts } from "./useScheduleDrafts"

// Utils
import { todayEntry } from "../../../lib/schedule"
import { appLocale } from "../../../utils/locale"

import type { User } from "../../../types/user"
import type { WorkoutList } from "../../../types/workout"

// Styles
import "./PlanScheduleView.css"

/**
 * Plan & schedule editor — 2-step wizard:
 *   1) Configure — Week start + Fixed editor OR Loop start + Loop builder
 *   2) Preview (read-only)
 *
 * The schedule mode (fixed / rotation) comes from the questionnaire and is
 * not editable here. Step 1 saves the week start + fixed week (or the
 * rotation loop) in ONE request when the user presses "Next"; the wizard
 * only advances once that save succeeded.
 */
/** What the shell hands the plan & schedule editor. */
export type PlanScheduleViewProps = {
  user: User | null
  workoutLists: WorkoutList[]
  onUpdateProfile: ProfileUpdater
  onBack?: () => void
}

export const PlanScheduleView = ({
  user,
  workoutLists,
  onUpdateProfile,
  onBack,
}: PlanScheduleViewProps) => {
  const { t, i18n } = useTranslation()
  const locale = appLocale(i18n.language)
  const schedule = user?.schedule ?? null
  const weekStartsOn = typeof schedule?.weekStartsOn === "number" ? schedule.weekStartsOn : 0
  const mode = schedule?.mode === "rotation" ? "rotation" : "fixed"

  // Editor state + save handlers (fixed week / rotation loop).
  const drafts = useScheduleDrafts({ schedule, weekStartsOn, onUpdateProfile, t })
  const { saving, fixedDraft, saveFixedWeek, saveRotation } = drafts

  const [step, setStep] = useState(STEP_CONFIGURE)
  const [weekStartsOnDraft, setWeekStartsOnDraft] = useState(weekStartsOn)
  const [loopPickerOpen, setLoopPickerOpen] = useState(false)
  const isCompact = useMediaQuery("(max-width: 639px)")

  // Esc steps back through the wizard, then exits from step 1 — same as the
  // questionnaire. Edits are already saved, so no confirmation is needed.
  useEffect(() => {
    if (typeof window === "undefined") return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (event.key !== "Escape" && event.key !== "Esc") return
      if (event.isComposing) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (saving !== null) return
      // The open day sheet owns Escape: its dismiss stack closes the sheet,
      // and stepping the wizard back at the same time would double-handle it.
      if (loopPickerOpen) return
      event.preventDefault()
      if (step > STEP_CONFIGURE) setStep((s) => Math.max(STEP_CONFIGURE, s - 1))
      else onBack?.()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [loopPickerOpen, onBack, saving, step])

  // Step labels for tracker (like questionnaire).
  const stepLabels = useMemo(() => [
    mode === "fixed" ? t("schedule.weekStartsOn") : t("schedule.rotationTitle"),
    t("schedule.previewTitle"),
  ], [t, mode])

  if (!user) {
    return (
      <section className="loading">
        <span className="spinner" aria-hidden="true"></span> {t("account.loading")}
      </section>
    )
  }

  const choices = buildScheduleChoices({ workoutLists, t })

  // Today preview from the *saved* schedule.
  const today = todayEntry(schedule)
  const todayList = today?.type === "workout" ? (workoutLists || []).find((l) => l.id === today.listId) ?? null : null

  // The wizard only moves on when the save behind the step actually landed.
  const goNext = async () => {
    if (step === STEP_CONFIGURE) {
      const saved = mode === "fixed"
        ? await saveFixedWeek(weekStartsOnDraft, fixedDraft)
        : await saveRotation()
      if (!saved) return
    }
    setStep((s) => Math.min(STEP_COUNT, s + 1))
  }
  const goBack = () => {
    if (step > STEP_CONFIGURE) setStep((s) => Math.max(STEP_CONFIGURE, s - 1))
    else onBack?.()
  }

  // Every edit persists immediately, including week start and individual
  // weekday picks — Next/Done only navigate.
  const pickWeekStart = (day: number) => {
    if (day === weekStartsOnDraft) return
    setWeekStartsOnDraft(day)
    saveFixedWeek(day, fixedDraft)
  }
  const pickFixedDay = (day: number, value: string | null) => {
    const next = { ...fixedDraft, [String(day)]: value || null }
    drafts.setFixedDraft(next)
    saveFixedWeek(weekStartsOnDraft, next)
  }

  return (
    <section className="plan-schedule">
      <Button className="back-button" onClick={onBack}>{t("common.back")}</Button>

      <header className="plan-schedule-header">
        <h2 className="workouts-title">{t("schedule.title")}</h2>
        <p className="plan-schedule-subtitle">{t("schedule.subtitle")}</p>
      </header>

      <ScheduleStepTracker step={step} stepLabels={stepLabels} />

      <div className="plan-schedule-panel">
        {/* Step 1: Configure — Week start (fixed) OR Loop builder (rotation) */}
        {step === STEP_CONFIGURE && (
          <ScheduleConfigureStep
            mode={mode}
            locale={locale}
            isCompact={isCompact}
            drafts={drafts}
            weekStartsOnDraft={weekStartsOnDraft}
            choices={choices}
            onPickWeekStart={pickWeekStart}
            onPickFixedDay={pickFixedDay}
            onGoBack={goBack}
            onGoNext={goNext}
            loopPickerOpen={loopPickerOpen}
            onOpenLoopPicker={() => setLoopPickerOpen(true)}
            onCloseLoopPicker={() => setLoopPickerOpen(false)}
          />
        )}

        {/* Step 2: Preview (read-only) */}
        {step === STEP_PREVIEW && (
          <SchedulePreviewStep
            today={today}
            todayList={todayList}
            routineLabel={choices.routineLabel}
            onGoBack={goBack}
            onBack={onBack}
          />
        )}
      </div>

      {/* Bottom step counter */}
      <div className="plan-schedule-nav">
        <span className="plan-schedule-step-of">{t("questionnaire.stepOf", { n: step, total: STEP_COUNT })}</span>
      </div>
    </section>
  )
}
