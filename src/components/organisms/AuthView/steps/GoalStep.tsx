// Libraries
import { useTranslation } from "react-i18next"

// Components
import { optionButton, optionField } from "../authOptionParts"
import { EXPERIENCE_OPTIONS } from "../authSignupConfig"
import type { SignupForm } from "../useSignupForm"

// Utils
import { goalName, PRESET_GOALS } from "../../../../lib/presets/index"
import { localizedText } from "../../../../lib/presets/localize"

/** The wizard state this step reads. */
export type GoalStepProps = { form: SignupForm }

// Survey step 3: goal + experience.
export const GoalStep = ({ form }: GoalStepProps) => {
  const { t } = useTranslation()
  const { lang } = form

  return (
    <>
      {optionField(t("auth.goalLabel"), (
        <div className="auth-options">
          {PRESET_GOALS.map((goalOption) => optionButton({
            key: goalOption.id,
            selected: form.goal === goalOption.id,
            onClick: () => { form.setGoal(goalOption.id); form.clearError() },
            children: (
              <span className="auth-option-inner">
                <span className="auth-option-icon" aria-hidden="true">{goalOption.icon}</span>
                <span>
                  <strong>{goalName(goalOption.id, lang)}</strong>
                  <small>{localizedText(goalOption.tagline, lang)}</small>
                </span>
              </span>
            ),
          }))}
        </div>
      ))}
      {optionField(t("auth.experienceLabel"), (
        <div className="auth-options">
          {EXPERIENCE_OPTIONS.map((option) => optionButton({
            key: option.id,
            selected: form.experience === option.id,
            onClick: () => { form.setExperience(option.id); form.clearError() },
            children: (
              <span className="auth-option-inner">
                <span className="auth-option-icon" aria-hidden="true">{option.icon}</span>
                <span>
                  <strong>{t(`questionnaire.experience.${option.id}`)}</strong>
                  <small>{t(`questionnaire.experience.${option.id}Desc`)}</small>
                </span>
              </span>
            ),
          }))}
        </div>
      ))}
    </>
  )
}
