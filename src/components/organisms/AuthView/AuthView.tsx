// React
import { type FormEvent, useEffect, useRef, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { BrandLogo, Button, SignupProgress } from "../../atoms/index"
import { FloatingField } from "../../molecules/index"
import { type FieldErrorAria, isValidName,STEP_COUNT, STEP_SUBTITLE_KEYS } from "./authSignupConfig"
import { SignupSteps } from "./SignupSteps"
import type { SignupFormArgs } from "./useSignupForm"
import { useSignupForm } from "./useSignupForm"

// Utils
import { login } from "../../../lib/api"

// Styles
import "./AuthView.css"

/** The two entry modes the gate can show. */
export type AuthViewMode = "login" | "signup"

/** What the auth gate hands the view: the auth contract, mode and exit. */
export type AuthViewProps = {
  onAuth: SignupFormArgs["onAuth"]
  initialMode?: AuthViewMode
  onBack?: () => void
}

// Auth page. Logging in is one step; signing up walks the training-goal survey
// as tap-to-select option cards and saves the answers with the account.
// onAuth(token, user, "signup", { answers, generatePlan }) hands the answers
// to the app so a starter plan can be generated right after signup.
export const AuthView = ({ onAuth, initialMode = "login", onBack }: AuthViewProps) => {
  const { t } = useTranslation()
  const [mode, setMode] = useState(initialMode)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loginError, setLoginError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  // Bumped on every submit, so repeating the same error shakes again.
  const [shakeTick, setShakeTick] = useState(0)
  // After a failed request the submit button stays red and clickable, and its
  // label becomes "that failed, tap to retry".
  const [submitFailed, setSubmitFailed] = useState(false)
  const previouslyFocusedRef = useRef<HTMLElement | null>(null)
  const subtitleRef = useRef<HTMLParagraphElement | null>(null)
  const formRef = useRef<HTMLFormElement | null>(null)

  const focusStepHeading = () => {
    requestAnimationFrame(() => subtitleRef.current?.focus())
  }

  const form = useSignupForm({ email, password, onAuth, focusStepHeading })
  const { clearError } = form

  const isSignup = mode === "signup"
  const error = isSignup ? form.error : loginError

  // Save focused element on mount, restore on unmount
  useEffect(() => {
    const active = document.activeElement
    previouslyFocusedRef.current = active instanceof HTMLElement ? active : null
    return () => {
      if (previouslyFocusedRef.current) {
        previouslyFocusedRef.current.focus()
      }
    }
  }, [])

  // A failed submit shakes the invalid fields: the class is re-applied each
  // time so the 420ms animation restarts even for an identical error message.
  useEffect(() => {
    if (!error) return
    const fields = formRef.current?.querySelectorAll<HTMLElement>('.auth-input[aria-invalid="true"]')
    if (!fields) return
    fields.forEach((el) => {
      el.classList.remove("is-shaking")
      // Forces a reflow between removal and re-add; without it a repeated
      // error would leave the finished animation in place.
      void el.offsetWidth
      el.classList.add("is-shaking")
    })
  }, [error, shakeTick])

  // Escape leaves the auth page; it must not silently wipe typed credentials.
  useEffect(() => {
    if (!onBack) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.preventDefault()
      setLoginError(null)
      clearError()
      onBack()
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [onBack, clearError])

  const switchMode = (next: AuthViewMode) => {
    setMode(next)
    setLoginError(null)
    setSubmitFailed(false)
    form.restart()
  }

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setLoginError(t("auth.errEmailPass"))
      return
    }
    setLoading(true)
    try {
      const { user } = await login(email.trim(), password)
      onAuth(user, "login")
    } catch (err) {
      // The API answers in English; keep auth failures in the UI language.
      setLoginError(err?.status === 401 ? t("auth.errInvalidCredentials") : t("auth.errRequest"))
      setSubmitFailed(true)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoginError(null)
    setSubmitFailed(false)
    form.clearError()
    // Counts attempts, so failing twice with the same message shakes again.
    setShakeTick((n) => n + 1)
    if (!isSignup) {
      await handleLogin()
      return
    }
    if (form.step < STEP_COUNT) {
      form.goNext()
      return
    }
    await form.submit()
  }

  const subtitle = !isSignup ? t("auth.subLogin") : t(STEP_SUBTITLE_KEYS[form.step])
  const title = isSignup ? t("auth.titleSignup") : t("auth.titleLogin")
  const errorAria: FieldErrorAria = error
    ? { "aria-invalid": true, "aria-describedby": "auth-error" }
    : {}

  return (
    <div className="auth-page">
      <div className="auth-page-inner">
        <header className="auth-page-header">
          <div className="auth-page-brand">
            <span className="brand-mark" aria-hidden="true"><BrandLogo /></span> Fitness Planner
          </div>
          <div className="auth-page-header-actions">
            {onBack && (
              <Button className="auth-page-back" onClick={onBack}>
                {t("auth.backToBrowsing")}
              </Button>
            )}
          </div>
        </header>

        {isSignup && <SignupProgress step={form.step} total={STEP_COUNT} />}

        <section className="auth-hero">
          <h1 className="auth-hero-title">{title}</h1>
          <p ref={subtitleRef} tabIndex={-1} className="auth-hero-subtitle" aria-live="polite">{subtitle}</p>
        </section>

        <section className="auth-form-panel">
          {/* noValidate: the app owns the error text below the fields (and the
              shake), instead of the browser's floating validation bubble. */}
          <form ref={formRef} className="auth-form" onSubmit={handleSubmit} noValidate>
            {isSignup ? (
              <SignupSteps
                form={form}
                email={email}
                setEmail={setEmail}
                password={password}
                setPassword={setPassword}
                errorAria={errorAria}
              />
            ) : (
              <>
                <FloatingField
                  label={t("auth.email")}
                  hint={t("auth.emailPh")}
                  inputClassName="auth-input"
                  {...errorAria}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <FloatingField
                  label={t("auth.password")}
                  hint={t("auth.passPhNew")}
                  inputClassName="auth-input"
                  {...errorAria}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </>
            )}

            {error && <div id="auth-error" className="auth-error" role="alert">{error}</div>}

            {!isSignup ? (
              <Button
                type="submit"
                className="auth-submit"
                disabled={loading}
                failed={submitFailed}
                retryLabel={t("common.retryFailed")}
              >
                {loading ? t("auth.wait") : t("auth.login")}
              </Button>
            ) : form.step < STEP_COUNT ? (
              <div className="auth-step-row">
                {form.step > 1 && (
                  <Button variant="ghost" className="auth-step-back" onClick={form.goBack}>
                    {t("auth.back")}
                  </Button>
                )}
                <Button
                  type="submit"
                  className="auth-submit auth-step-next"
                  disabled={(form.step === 1 && !isValidName(form.name)) || !form.stepAnswersComplete()}
                >
                  {t("auth.next")}
                </Button>
              </div>
            ) : (
              <div className="auth-step-row">
                <Button variant="ghost" className="auth-step-back" onClick={form.goBack}>
                  {t("auth.back")}
                </Button>
                <Button
                  type="submit"
                  className="auth-submit auth-step-next"
                  disabled={form.loading}
                  failed={form.submitFailed}
                  retryLabel={t("common.retryFailed")}
                >
                  {form.loading ? t("auth.wait") : t("auth.signup")}
                </Button>
              </div>
            )}
          </form>
        </section>

        {!isSignup && (
          <footer className="auth-page-footer">
            <Button
              variant="ghost"
              className="auth-page-switch"
              onClick={() => switchMode("signup")}
            >
              {t("auth.toSignup")}
            </Button>
          </footer>
        )}
      </div>
    </div>
  )
}
