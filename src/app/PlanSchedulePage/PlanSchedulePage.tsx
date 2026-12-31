import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

import { AuthTemplate, PlanScheduleView, type ProfileUpdater } from "../../components/index"

import type { User, WorkoutList } from "../../types/index"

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
