import type { ReactNode } from "react"

import { AuthView } from "../../components/organisms/index"
import { AuthTemplate } from "../../components/templates/index"
import type { AuthMode } from "../useAppUiState"

import type { PlanAnswers } from "../../lib/presets"

import type { User } from "../../types/user"

/** What the shell hands the auth gate. */
export type AuthPageProps = {
  banner: ReactNode
  authMode: AuthMode
  /** Signs in or registers, then optionally seeds the plan from the survey. */
  onAuth: (
    authedUser: User,
    mode?: string,
    options?: { generatePlan?: boolean; answers?: PlanAnswers },
  ) => Promise<void>
  onBack: () => void
}

/**
 * Auth gate page. Thin composition.
 */
export const AuthPage = ({ banner, authMode, onAuth, onBack }: AuthPageProps) => {
  return (
    <AuthTemplate banner={banner}>
      <AuthView key={authMode} initialMode={authMode} onAuth={onAuth} onBack={onBack} />
    </AuthTemplate>
  )
}
