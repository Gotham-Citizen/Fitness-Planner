// React
import { type Dispatch, type SetStateAction } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { FloatingField } from "../../molecules/index"
import { optionButton, optionField } from "./authOptionParts"
import type { FieldErrorAria } from "./authSignupConfig"
import type { SignupForm } from "./useSignupForm"

/** The account fields plus the wizard state step 9 reads. */
export type SignupAccountStepProps = {
  form: SignupForm
  email: string
  setEmail: Dispatch<SetStateAction<string>>
  password: string
  setPassword: Dispatch<SetStateAction<string>>
  errorAria: FieldErrorAria
}

// Step 9: email, password and the starter-plan choice.
export const SignupAccountStep = ({
  form,
  email,
  setEmail,
  password,
  setPassword,
  errorAria,
}: SignupAccountStepProps) => {
  const { t } = useTranslation()

  return (
    <>
      <FloatingField
        label={t("auth.email")}
        hint={t("auth.emailPh")}
        inputClassName="auth-input"
        {...errorAria}
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => { setEmail(e.target.value); form.clearError() }}
        autoFocus
      />
      <FloatingField
        label={t("auth.password")}
        hint={t("auth.passPhNew")}
        inputClassName="auth-input"
        {...errorAria}
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => { setPassword(e.target.value); form.clearError() }}
      />
      {optionField(t("auth.planLabel"), (
        <div className="auth-options">
          {optionButton({
            key: "plan-yes",
            selected: form.generatePlan === "yes",
            onClick: () => { form.setGeneratePlan("yes"); form.clearError() },
            children: (
              <span className="auth-option-inner">
                <span>
                  <strong>{t("auth.planYes")}</strong>
                </span>
              </span>
            ),
          })}
          {optionButton({
            key: "plan-no",
            selected: form.generatePlan === "no",
            onClick: () => { form.setGeneratePlan("no"); form.clearError() },
            children: (
              <span className="auth-option-inner">
                <span>
                  <strong>{t("auth.planNo")}</strong>
                </span>
              </span>
            ),
          })}
        </div>
      ))}
    </>
  )
}
