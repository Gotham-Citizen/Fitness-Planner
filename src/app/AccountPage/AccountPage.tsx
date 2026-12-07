import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

import { AccountView } from "../../components/organisms/index"
import { AuthTemplate } from "../../components/templates/index"

import type { User } from "../../types/user"

/** What the shell hands the account page. */
export type AccountPageProps = {
  banner: ReactNode
  user: User | null
  theme: string
  onPickTheme: (next: string) => void
  onUpdateProfile: (patch: Record<string, unknown>) => Promise<unknown>
  onSetTargetWeight: (targetWeight: number) => Promise<unknown>
  onDeleteAccount: () => Promise<unknown>
  onLogout: () => void
  onOpenTimerAlerts: () => void
  onOpenQuestionnaire: () => void
  onOpenPlanSchedule: () => void
}

/**
 * Account page. Thin composition.
 */
export const AccountPage = ({
  banner,
  user,
  theme,
  onPickTheme,
  onUpdateProfile,
  onSetTargetWeight,
  onDeleteAccount,
  onLogout,
  onOpenTimerAlerts,
  onOpenQuestionnaire,
  onOpenPlanSchedule,
}: AccountPageProps) => {
  const { t } = useTranslation()

  return (
    <AuthTemplate banner={banner} pageTitle={user?.name?.trim() || t("nav.accountSettings")}>
      <AccountView
        user={user}
        theme={theme}
        onPickTheme={onPickTheme}
        onUpdateProfile={onUpdateProfile}
        onSetTargetWeight={onSetTargetWeight}
        onDeleteAccount={onDeleteAccount}
        onLogout={onLogout}
        onOpenTimerAlerts={onOpenTimerAlerts}
        onOpenQuestionnaire={onOpenQuestionnaire}
        onOpenPlanSchedule={onOpenPlanSchedule}
      />
    </AuthTemplate>
  )
}
