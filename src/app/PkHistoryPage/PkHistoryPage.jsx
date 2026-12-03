// Libraries
import { useTranslation } from "react-i18next"

// Components
import { AuthTemplate, PkHistoryView } from "../../components/index.js"

/** PK history route: finished matches, newest first. */
export const PkHistoryPage = ({ banner, matches, user, onOpen, onDelete, onBack }) => {
  const { t } = useTranslation()

  return (
    <AuthTemplate banner={banner} pageTitle={t("pk.history")}>
      <PkHistoryView matches={matches} user={user} onOpen={onOpen} onDelete={onDelete} onBack={onBack} />
    </AuthTemplate>
  )
}
