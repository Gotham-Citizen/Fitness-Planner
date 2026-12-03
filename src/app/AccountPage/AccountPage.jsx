import { useTranslation } from "react-i18next"

import { AccountView } from "../../components/organisms/index.js"
import { AuthTemplate } from "../../components/templates/index.js"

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
}) => {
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
