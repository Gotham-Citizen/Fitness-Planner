// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button } from "../../atoms/index"
import { formatAccountDate, normalizeLanguageCode } from "./accountOptions"

// Utils
import { equipmentName, goalName } from "../../../lib/presets/index"
import { localeFromI18n } from "../../../utils/locale"

import type { User } from "../../../types/user"

/** What the goals card receives. */
export type AccountGoalsCardProps = {
  user: User | null
  onOpenQuestionnaire?: () => void
}

export const AccountGoalsCard = ({ user, onOpenQuestionnaire }: AccountGoalsCardProps) => {
  const { t, i18n } = useTranslation()
  const locale = localeFromI18n(i18n)
  const currentLanguage = normalizeLanguageCode(i18n.language || user?.language)

  return (
    <div className="account-card">
      <h3 className="account-section-title">{t("account.goalsTitle")}</h3>
      {user?.questionnaire ? (
        <>
          <div className="account-row">
            <span className="account-label">{t("questionnaire.q1")}</span>
            <span className="account-value">{goalName(user.questionnaire.goal ?? "", currentLanguage)}</span>
          </div>
          <div className="account-row">
            <span className="account-label">{t("questionnaire.experienceLabel")}</span>
            <span className="account-value">{t(`questionnaire.experience.${user.questionnaire.experience}`)}</span>
          </div>
          <div className="account-row">
            <span className="account-label">{t("questionnaire.q3")}</span>
            <span className="account-value">{t("questionnaire.daysOption", { count: user.questionnaire.daysPerWeek })}</span>
          </div>
          <div className="account-row">
            <span className="account-label">{t("questionnaire.q4")}</span>
            <span className="account-value">{equipmentName(user.questionnaire.equipment ?? "", currentLanguage)}</span>
          </div>
          {user.questionnaire.sessionMinutes ? (
            <div className="account-row">
              <span className="account-label">{t("questionnaire.q5")}</span>
              <span className="account-value">{t("questionnaire.sessionOption", { count: user.questionnaire.sessionMinutes })}</span>
            </div>
          ) : null}
          <div className="account-row">
            <span className="account-label">{t("account.goalsUpdated")}</span>
            <span className="account-value">{user.questionnaireUpdatedAt ? formatAccountDate(user.questionnaireUpdatedAt, locale) : "—"}</span>
          </div>
          <div className="account-goals-actions">
            <Button variant="secondary" onClick={onOpenQuestionnaire}>
              {t("account.goalsRetake")}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="account-goals-empty">{t("account.goalsEmpty")}</p>
          <div className="account-goals-actions">
            <Button variant="secondary" onClick={onOpenQuestionnaire}>
              {t("account.goalsFill")}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
