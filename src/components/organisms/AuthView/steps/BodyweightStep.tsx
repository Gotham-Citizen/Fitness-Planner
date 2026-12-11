// Libraries
import { useTranslation } from "react-i18next"

// Components
import { FloatingField } from "../../../molecules/index"
import { optionButton, optionField } from "../authOptionParts"
import type { FieldErrorAria } from "../authSignupConfig"
import type { SignupForm } from "../useSignupForm"

/** The wizard state this step reads, plus its error ARIA. */
export type BodyweightStepProps = {
  form: SignupForm
  errorAria: FieldErrorAria
}

// Survey step 7: bodyweight and its unit.
export const BodyweightStep = ({ form, errorAria }: BodyweightStepProps) => {
  const { t } = useTranslation()

  return (
    <>
      <FloatingField
        label={t("auth.bodyweightLabel")}
        hint={t("auth.bodyweightHint")}
        inputClassName="auth-input"
        {...errorAria}
        type="number"
        inputMode="decimal"
        min={20}
        max={400}
        step="0.1"
        value={form.bodyweight}
        onChange={(e) => { form.setBodyweight(e.target.value); form.clearError() }}
        autoFocus
      />
      {optionField(t("auth.bodyweightUnit"), (
        <div className="auth-options auth-options-row">
          {["kg", "lbs"].map((unit) => optionButton({
            key: unit,
            selected: form.bodyweightUnit === unit,
            onClick: () => { form.setBodyweightUnit(unit); form.clearError() },
            children: (
              <span className="auth-option-inner auth-option-plain">
                <strong>{unit}</strong>
              </span>
            ),
          }))}
        </div>
      ))}
    </>
  )
}
