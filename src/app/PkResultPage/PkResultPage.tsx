// Libraries
import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

// Hooks
import { usePkMatch } from "../../hooks/index"
import type { ShowError, Translate } from "../../hooks/types"

// Components
import { AuthTemplate, PkResultView } from "../../components/index"
import type { ThrowRequest } from "../useSocialFlow"

import type { User } from "../../types/user"

/** What the shell hands the PK result page. */
export type PkResultPageProps = {
  banner: ReactNode
  matchId: string | null
  user: User | null
  busy: boolean
  throwCounts?: Record<string, number>
  showError: ShowError
  translate: Translate
  onThrow: (request: ThrowRequest) => Promise<unknown>
  onBack: () => void
}

/** Standalone result step; polls until the opponent finishes if necessary. */
export const PkResultPage = ({
  banner,
  matchId,
  user,
  busy,
  throwCounts = {},
  showError,
  translate,
  onThrow,
  onBack,
}: PkResultPageProps) => {
  const { t } = useTranslation()
  const { match } = usePkMatch({ matchId, showError, translate })

  return (
    <AuthTemplate banner={banner} pageTitle={t("pk.resultTitle")}>
      <PkResultView
        match={match}
        user={user}
        busy={busy}
        throwCounts={throwCounts}
        onThrow={onThrow}
        onBack={onBack}
      />
    </AuthTemplate>
  )
}
