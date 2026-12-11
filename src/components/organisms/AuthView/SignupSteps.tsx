// React
import { type Dispatch, type SetStateAction } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { FloatingField } from "../../molecules/index"
import { type FieldErrorAria, STEP_COUNT } from "./authSignupConfig"
import { SignupAccountStep } from "./SignupAccountStep"
import { SignupProfileSteps } from "./SignupProfileSteps"
import type { SignupForm } from "./useSignupForm"

/** What the wizard shell passes down to the current step. */
export type SignupStepsProps = {
  form: SignupForm
  email: string
  setEmail: Dispatch<SetStateAction<string>>
  password: string
  setPassword: Dispatch<SetStateAction<string>>
  errorAria: FieldErrorAria
}

// Fields for the current wizard step. Presentational: every value and setter
// comes from useSignupForm.
export const SignupSteps = ({
  form,
  email,
  setEmail,
  password,
  setPassword,
  errorAria,
}: SignupStepsProps) => {
  const { t } = useTranslation()

  if (form.step === 1) {
    return (
      <FloatingField
        label={t("auth.yourName")}
        hint={t("auth.namePh")}
        inputClassName="auth-input"
        {...errorAria}
        type="text"
        autoComplete="nickname"
        value={form.name}
        onChange={(e) => { form.setName(e.target.value); form.clearError() }}
        maxLength={30}
        autoFocus
      />
    )
  }

  if (form.step >= STEP_COUNT) {
    return (
      <SignupAccountStep
        form={form}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        errorAria={errorAria}
      />
    )
  }

  return <SignupProfileSteps form={form} errorAria={errorAria} />
}
