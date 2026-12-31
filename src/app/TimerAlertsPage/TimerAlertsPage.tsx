import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

import { AuthTemplate, TimerAlertsView } from "../../components/index"

import type { User } from "../../types/index"

/** What the shell hands the timer-alerts settings page. */
export type TimerAlertsPageProps = {
  banner: ReactNode
  user: User | null
  onUpdateProfile: (patch: Record<string, unknown>) => Promise<unknown>
  onBack: () => void
}

/**
 * Timer alerts settings page. Thin composition.
 */
export const TimerAlertsPage = ({ banner, user, onUpdateProfile, onBack }: TimerAlertsPageProps) => {
  const { t } = useTranslation()

  return (
    <AuthTemplate banner={banner} pageTitle={t("timer.title")}>
      <TimerAlertsView user={user} onUpdateProfile={onUpdateProfile} onBack={onBack} />
    </AuthTemplate>
  )
}
