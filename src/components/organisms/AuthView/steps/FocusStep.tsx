// Libraries
import { useTranslation } from "react-i18next"

// Components
import { optionButton, optionField } from "../authOptionParts"
import type { SignupForm } from "../useSignupForm"

// Utils
import { bodyPartName, PRESET_BODY_PARTS } from "../../../../lib/presets/index"

/** The wizard state this step reads. */
export type FocusStepProps = { form: SignupForm }

// Survey step 4: focus areas.
export const FocusStep = ({ form }: FocusStepProps) => {
  const { t } = useTranslation()
  const { lang } = form

  return (
    <>
      {optionField(t("auth.focusLabel"), (
        <div className="auth-options auth-options-focus">
          {PRESET_BODY_PARTS.map((part) => optionButton({
            key: part.id,
            selected: form.focus.includes(part.id),
            onClick: () => form.toggleFocus(part.id),
            children: (
              <span className="auth-option-inner auth-option-plain">
                <strong>{bodyPartName(part.id, lang)}</strong>
              </span>
            ),
          }))}
        </div>
      ))}
      <p className="auth-field-hint">{t("auth.focusHint")}</p>
    </>
  )
}
