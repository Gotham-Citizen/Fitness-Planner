// Libraries
import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

// Components
import { AuthTemplate, PkHistoryView } from "../../components/index"

import type { PkMatch } from "../../types/pk"
import type { User } from "../../types/user"

/** What the shell hands the PK history page. */
export type PkHistoryPageProps = {
  banner: ReactNode
  matches: PkMatch[]
  user: User | null
  onOpen: (matchId: string) => void
  onDelete: (matchId: string) => Promise<void>
  onBack: () => void
}

/** PK history route: finished matches, newest first. */
export const PkHistoryPage = ({
  banner,
  matches,
  user,
  onOpen,
  onDelete,
  onBack,
}: PkHistoryPageProps) => {
  const { t } = useTranslation()

  return (
    <AuthTemplate banner={banner} pageTitle={t("pk.history")}>
      <PkHistoryView
        matches={matches}
        user={user}
        onOpen={(id) => onOpen(String(id))}
        onDelete={(id) => onDelete(String(id))}
        onBack={onBack}
      />
    </AuthTemplate>
  )
}
