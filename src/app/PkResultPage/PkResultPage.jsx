// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import { usePkMatch } from "../../hooks/index.js"

// Components
import { AuthTemplate, PkResultView } from "../../components/index.js"

/** Standalone result step; polls until the opponent finishes if necessary. */
export const PkResultPage = ({ banner, matchId, user, busy, throwCounts = {}, showError, translate, onThrow, onBack }) => {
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
