// Libraries
import { useTranslation } from "react-i18next"

// Components
import { optionButton, optionField } from "../authOptionParts"
import { GENDER_OPTIONS } from "../authSignupConfig"
import type { SignupForm } from "../useSignupForm"

/** The wizard state this step reads. */
export type GenderStepProps = { form: SignupForm }

// Survey step 2: gender.
export const GenderStep = ({ form }: GenderStepProps) => {
  const { t } = useTranslation()

  return optionField(t("auth.genderLabel"), (
    <div className="auth-options auth-options-row">
      {GENDER_OPTIONS.map((option) => optionButton({
        key: option.id,
        selected: form.gender === option.id,
        onClick: () => { form.setGender(option.id); form.clearError() },
        children: (
          <span className="auth-option-inner auth-option-plain">
            <strong>{t(`auth.${option.key}`)}</strong>
          </span>
        ),
      }))}
    </div>
  ))
}
