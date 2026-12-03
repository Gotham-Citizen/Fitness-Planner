import { useTranslation } from "react-i18next"

import { TimerAlertsView } from "../../components/organisms/index.js"
import { AuthTemplate } from "../../components/templates/index.js"

/**
 * Timer alerts settings page. Thin composition.
 */
export const TimerAlertsPage = ({ banner, user, onUpdateProfile, onBack }) => {
  const { t } = useTranslation()

  return (
    <AuthTemplate banner={banner} pageTitle={t("timer.title")}>
      <TimerAlertsView user={user} onUpdateProfile={onUpdateProfile} onBack={onBack} />
    </AuthTemplate>
  )
}
