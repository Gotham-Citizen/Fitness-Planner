import { useTranslation } from "react-i18next"

import { PlanScheduleView } from "../../components/organisms/index.js"
import { AuthTemplate } from "../../components/templates/index.js"

/**
 * Plan & schedule settings page. Thin composition.
 */
export const PlanSchedulePage = ({ banner, user, workoutLists, onUpdateProfile, onBack }) => {
  const { t } = useTranslation()

  return (
    <AuthTemplate banner={banner} pageTitle={t("schedule.title")}>
      <PlanScheduleView
        user={user}
        workoutLists={workoutLists}
        onUpdateProfile={onUpdateProfile}
        onBack={onBack}
      />
    </AuthTemplate>
  )
}
