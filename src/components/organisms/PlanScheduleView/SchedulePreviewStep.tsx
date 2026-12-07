// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button } from "../../atoms/index"

import type { ScheduleEntry } from "../../../lib/schedule"

import type { WorkoutList } from "../../../types/workout"

/** What step 2 of the schedule wizard receives. */
export type SchedulePreviewStepProps = {
  today: ScheduleEntry | null
  todayList: WorkoutList | null
  routineLabel: (list: WorkoutList | null | undefined) => string
  onGoBack: () => void
  onBack?: () => void
}

/** Step 2: read-only preview of what today looks like on the saved schedule. */
export const SchedulePreviewStep = ({
  today,
  todayList,
  routineLabel,
  onGoBack,
  onBack,
}: SchedulePreviewStepProps) => {
  const { t } = useTranslation()

  return (
    <div className="account-card">
      <h3 className="account-section-title">{t("schedule.previewTitle")}</h3>
      {today == null ? (
        <p className="account-hint">{t("schedule.previewEmpty")}</p>
      ) : todayList ? (
        <div className="account-row">
          <span className="account-label">{t("schedule.previewToday")}</span>
          <span className="account-value">{routineLabel(todayList)}</span>
        </div>
      ) : (
        <div className="account-row">
          <span className="account-label">{t("schedule.previewToday")}</span>
          <span className="account-value">{t("schedule.restDay")}</span>
        </div>
      )}

      <div className="plan-schedule-step-actions">
        <Button variant="ghost" onClick={onGoBack}>{t("auth.back")}</Button>
        <Button variant="primary" onClick={onBack}>{t("common.done")}</Button>
      </div>
    </div>
  )
}
