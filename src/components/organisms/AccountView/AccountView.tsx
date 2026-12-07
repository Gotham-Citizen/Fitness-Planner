// Libraries
import { useTranslation } from "react-i18next"

import { AccountGoalsCard } from "./AccountGoalsCard"
import { AccountPersonalCard } from "./AccountPersonalCard"
import { AccountPickers } from "./AccountPickers"
import { AccountPrefsCard } from "./AccountPrefsCard"
import { AccountSessionCard } from "./AccountSessionCard"
import type { ProfilePatch } from "./accountTypes"
import { useAccountEditor } from "./useAccountEditor"

import type { User } from "../../../types/user"

// Styles
import "./AccountView.css"

/** What the account page receives from the app shell. */
export type AccountViewProps = {
  user: User | null
  theme: string
  onPickTheme?: (theme: string) => void
  onUpdateProfile: (patch: ProfilePatch) => Promise<unknown>
  onSetTargetWeight?: (weight: number) => unknown
  onLogout: () => void
  onDeleteAccount?: () => unknown
  onOpenTimerAlerts: () => void
  onOpenQuestionnaire: () => void
  onOpenPlanSchedule: () => void
}

export const AccountView = (props: AccountViewProps) => {
  const { t } = useTranslation()

  // The editor's hooks must run unconditionally, so the signed-out shell is a
  // separate component that receives a user that exists.
  if (!props.user) {
    return (
      <section className="loading">
        <span className="spinner" aria-hidden="true"></span> {t("account.loading")}
      </section>
    )
  }

  return <AccountViewInner {...props} user={props.user} />
}

type AccountViewInnerProps = AccountViewProps & { user: User }

const AccountViewInner = ({
  user,
  theme,
  onPickTheme,
  onUpdateProfile,
  onSetTargetWeight,
  onLogout,
  onDeleteAccount,
  onOpenTimerAlerts,
  onOpenQuestionnaire,
  onOpenPlanSchedule,
}: AccountViewInnerProps) => {
  const editor = useAccountEditor({ user, theme, onUpdateProfile, onSetTargetWeight, onDeleteAccount })
  const displayName = user.name?.trim() || "user"
  const initial = displayName.charAt(0).toUpperCase() || "?"

  return (
    <section className="account-view">
      <div className="account-header">
        <div className="account-avatar" aria-hidden="true">{initial}</div>
        <div className="account-header-text">
          <h2 className="workouts-title account-title">{displayName}</h2>
        </div>
      </div>

      <AccountPersonalCard user={user} editor={editor} />

      <AccountGoalsCard user={user} onOpenQuestionnaire={onOpenQuestionnaire} />

      <AccountPrefsCard
        user={user}
        editor={editor}
        onOpenTimerAlerts={onOpenTimerAlerts}
        onOpenPlanSchedule={onOpenPlanSchedule}
      />

      <AccountSessionCard user={user} editor={editor} onLogout={onLogout} />

      <AccountPickers user={user} editor={editor} onPickTheme={onPickTheme} />
    </section>
  )
}
