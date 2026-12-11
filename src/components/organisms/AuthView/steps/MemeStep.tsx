// Libraries
import { useTranslation } from "react-i18next"

// Components
import { optionButton, optionField } from "../authOptionParts"
import { MEME_PREFERENCE_OPTIONS } from "../authSignupConfig"
import type { SignupForm } from "../useSignupForm"

/** The wizard state this step reads. */
export type MemeStepProps = { form: SignupForm }

// Survey step 8: meme preference.
export const MemeStep = ({ form }: MemeStepProps) => {
  const { t } = useTranslation()

  return (
    <>
      {optionField(t("auth.memePreference"), (
        <div className="auth-options auth-options-row">
          {MEME_PREFERENCE_OPTIONS.map((option) => optionButton({
            key: option.id,
            selected: form.memeMode === option.id,
            onClick: () => { form.setMemeMode(option.id); form.clearError() },
            children: (
              <span className="auth-option-inner">
                <span className="auth-option-icon" aria-hidden="true">{option.icon}</span>
                <strong>{t(option.labelKey)}</strong>
              </span>
            ),
          }))}
        </div>
      ))}
      <p className="auth-field-hint">{t("auth.memeHint")}</p>
    </>
  )
}
