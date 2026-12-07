// Libraries
import { useTranslation } from "react-i18next"

/** Two-step tracker, same pattern as the questionnaire. */
export type ScheduleStepTrackerProps = {
  step: number
  stepLabels: string[]
}

export const ScheduleStepTracker = ({ step, stepLabels }: ScheduleStepTrackerProps) => {
  const { t } = useTranslation()

  return (
    <ol className="plan-schedule-tracker" aria-label={t("questionnaire.stepOf", { n: step, total: stepLabels.length })}>
      {stepLabels.map((label: string, index: number) => (
        <li
          key={label}
          className={`plan-schedule-step${index + 1 === step ? " is-active" : ""}${index + 1 < step ? " is-done" : ""}`}
        >
          <span className="plan-schedule-step-num" aria-hidden="true">
            {index + 1 < step ? "✓" : index + 1}
          </span>
          <span className="plan-schedule-step-label">{label}</span>
        </li>
      ))}
    </ol>
  )
}
