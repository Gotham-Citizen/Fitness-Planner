import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

import { PlanScheduleView } from "../../components/organisms/index"
import type { ProfileUpdater } from "../../components/organisms/PlanScheduleView/useScheduleDrafts"
import { AuthTemplate } from "../../components/templates/index"

import type { User } from "../../types/user"
import type { WorkoutList } from "../../types/workout"

/** What the shell hands the plan & schedule settings page. */
export type PlanSchedulePageProps = {
  banner: ReactNode
  user: User | null
  workoutLists: WorkoutList[]
  onUpdateProfile: ProfileUpdater
  onBack: () => void
}

/**
 * Plan & schedule settings page. Thin composition.
 */
export const PlanSchedulePage = ({
  banner,
  user,
  workoutLists,
  onUpdateProfile,
  onBack,
}: PlanSchedulePageProps) => {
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
