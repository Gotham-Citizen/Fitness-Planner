// React
import { useEffect, useRef, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { BrandLogo, Button, SignupProgress } from "../../atoms/index.js"
import { FloatingField } from "../../molecules/index.js"

// Utils
import { login, signup } from "../../../lib/api.js"
import { isValidBodyweight } from "../../../lib/bodyweight.js"
import {
  bodyPartName,
  equipmentName,
  goalName,
  PRESET_BODY_PARTS,
  PRESET_EQUIPMENT,
  PRESET_GOALS,
  QUESTIONNAIRE_DAYS,
  QUESTIONNAIRE_SESSION_MINUTES,
} from "../../../lib/presets/index.js"
import { normalizeLang } from "../../../utils/locale.js"
import { isValidEmail } from "../../../utils/validation.js"

// Styles
import "./AuthView.css"

const STEP_COUNT = 9

const SCHEDULE_MODES = ["fixed", "rotation"]
const LOOP_MIN = 1
const LOOP_MAX = 6

const EXPERIENCE_OPTIONS = [
  { id: "beginner", icon: "🌱" },
  { id: "intermediate", icon: "⚡" },
  { id: "advanced", icon: "🔥" },
]

const GENDER_OPTIONS = [
  { id: "male", key: "male" },
  { id: "female", key: "female" },
  { id: "other", key: "other" },
]

const MEME_PREFERENCE_OPTIONS = [
  { id: "cat", labelKey: "auth.memeCat", icon: "🐱" },
  { id: "dog", labelKey: "auth.memeDog", icon: "🐶" },
  { id: "both", labelKey: "auth.memeBoth", icon: "🐱🐶" },
  { id: "off", labelKey: "auth.memeNone", icon: "🚫" },
]

const isValidName = (value) => {
  const trimmed = String(value || "").trim()
  return trimmed.length >= 2 && trimmed.length <= 30
}

// Tap-to-select option card — mirrors the retake questionnaire's
// question-option (aria-pressed + is-selected highlight).
const optionButton = ({ key: optionKey, selected, onClick, children, className = "" }) => (
  <button
    key={optionKey}
    type="button"
    className={`auth-option${selected ? " is-selected" : ""} ${className}`}
    onClick={onClick}
    aria-pressed={selected}
  >
    {children}
  </button>
)

// Field label above a group of option cards (replaces label + select).
const optionField = (labelText, children) => (
  <div className="auth-field">
    <span className="auth-field-label">{labelText}</span>
    {children}
  </div>
)

// Signup wizard. The training-goal survey (goal, experience, days, session
// length, equipment, starter-plan choice) is collected here as tap-to-select
// option cards — same choices as the retake questionnaire, no dropdowns —
// and saved with the account at creation.
// onAuth(token, user, "signup", { answers, generatePlan }) hands the answers
// to the app so a starter plan can be generated right after signup.
export const AuthView = ({ onAuth, initialMode = "login", onBack }) => {
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)
  const [mode, setMode] = useState(initialMode)
  const [step, setStep] = useState(1)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [gender, setGender] = useState("")
  const [goal, setGoal] = useState("")
  const [experience, setExperience] = useState("")
  const [focus, setFocus] = useState(["full-body"])
  const [scheduleMode, setScheduleMode] = useState("fixed")
  const [daysPerWeek, setDaysPerWeek] = useState("")
  const [workoutDays, setWorkoutDays] = useState(2)
  const [restDays, setRestDays] = useState(1)
  const [sessionMinutes, setSessionMinutes] = useState("")
  const [equipment, setEquipment] = useState("")
  const [bodyweight, setBodyweight] = useState("")
  const [bodyweightUnit, setBodyweightUnit] = useState("kg")
  const [generatePlan, setGeneratePlan] = useState("yes")
  const [memeMode, setMemeMode] = useState("")
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  // Bumped on every submit, so repeating the same error shakes again.
  const [shakeTick, setShakeTick] = useState(0)
  // 网络请求失败后提交按钮保持红色可点，文案换成“失败了，点我重试”。
  const [submitFailed, setSubmitFailed] = useState(false)
  const previouslyFocusedRef = useRef(null)
  const subtitleRef = useRef(null)
  const formRef = useRef(null)

  // Save focused element on mount, restore on unmount
  useEffect(() => {
    previouslyFocusedRef.current = document.activeElement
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
    const fields = formRef.current?.querySelectorAll('.auth-input[aria-invalid="true"]')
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
    const handleKeyDown = (e) => {
      if (e.key !== "Escape") return
      e.preventDefault()
      setError(null)
      onBack()
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [onBack])

  const switchMode = (next) => {
    setMode(next)
    setError(null)
    setSubmitFailed(false)
    if (next === "signup") setStep(1)
  }

  const stepAnswersComplete = () => {
    if (step === 2) return Boolean(gender)
    if (step === 3) return Boolean(goal && experience)
    if (step === 4) return focus.length > 0
    if (step === 5) return scheduleMode === "rotation"
      ? Boolean(workoutDays && restDays)
      : Boolean(daysPerWeek)
    if (step === 6) return Boolean(equipment)
    if (step === 7) return isValidBodyweight(bodyweight)
    if (step === 8) return Boolean(memeMode)
    return true
  }

  const validateStep = () => {
    if (step === 1 && !isValidName(name)) {
      setError(t("auth.errName"))
      return false
    }
    if (step === 2 && !gender) {
      setError(t("auth.errGender"))
      return false
    }
    if (step === 3 && !goal) {
      setError(t("auth.errGoal"))
      return false
    }
    if (step === 3 && !experience) {
      setError(t("auth.errExperience"))
      return false
    }
    if (step === 4 && !focus.length) {
      setError(t("auth.errFocus"))
      return false
    }
    if (step === 5 && scheduleMode === "fixed" && !daysPerWeek) {
      setError(t("auth.errDays"))
      return false
    }
    if (step === 6 && !equipment) {
      setError(t("auth.errEquipment"))
      return false
    }
    if (step === 7 && !isValidBodyweight(bodyweight)) {
      setError(t("auth.errBodyweight"))
      return false
    }
    if (step === 8 && !memeMode) {
      setError(t("auth.errMeme"))
      return false
    }
    return true
  }

  const focusStepHeading = () => {
    requestAnimationFrame(() => subtitleRef.current?.focus?.())
  }

  const handleNext = () => {
    setError(null)
    if (!validateStep()) return
    setStep((s) => Math.min(STEP_COUNT, s + 1))
    focusStepHeading()
  }

  const handleBackStep = () => {
    setError(null)
    setStep((s) => Math.max(1, s - 1))
    focusStepHeading()
  }

  // "General / full body" is exclusive; selecting another area clears it,
  // and clearing the last area restores the general option.
  const toggleFocus = (partId) => {
    setError(null)
    setFocus((current) => {
      if (partId === "full-body") return ["full-body"]
      const selected = current.filter((part) => part !== "full-body")
      const next = selected.includes(partId)
        ? selected.filter((part) => part !== partId)
        : [...selected, partId]
      return next.length ? next : ["full-body"]
    })
  }

  const changeLoopPart = (field, delta) => {
    setError(null)
    const setter = field === "workoutDays" ? setWorkoutDays : setRestDays
    setter((current) => Math.min(LOOP_MAX, Math.max(LOOP_MIN, current + delta)))
  }

  // One repeating cycle laid out across a week: workout days then rest days.
  const loopPreview = Array.from({ length: 7 }, (_, index) => {
    const position = index % (workoutDays + restDays)
    return position < workoutDays
      ? { key: index, kind: "workout", label: `${t("auth.workoutShort")}${position + 1}` }
      : { key: index, kind: "rest", label: t("auth.restShort") }
  })

  const stepperField = (label, field, value) => (
    <div className="auth-stepper-row">
      <span className="auth-field-label">{label}</span>
      <div className="auth-stepper">
        <button
          type="button"
          className="auth-stepper-button"
          onClick={() => changeLoopPart(field, -1)}
          disabled={value <= LOOP_MIN}
          aria-label={`${t("auth.stepperMinus")} ${label}`}
        >
          −
        </button>
        <span className="auth-stepper-value" aria-live="polite">{value}</span>
        <button
          type="button"
          className="auth-stepper-button"
          onClick={() => changeLoopPart(field, 1)}
          disabled={value >= LOOP_MAX}
          aria-label={`${t("auth.stepperPlus")} ${label}`}
        >
          +
        </button>
      </div>
    </div>
  )

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError(t("auth.errEmailPass"))
      return
    }
    setLoading(true)
    try {
      const { user } = await login(email.trim(), password)
      onAuth(user, "login")
    } catch (err) {
      // The API answers in English; keep auth failures in the UI language.
      setError(err?.status === 401 ? t("auth.errInvalidCredentials") : err.message)
      setSubmitFailed(true)
    } finally {
      setLoading(false)
    }
  }

  const handleSignup = async () => {
    if (!isValidName(name)) {
      setError(t("auth.errName"))
      setStep(1)
      return
    }
    if (!goal) {
      setError(t("auth.errGoal"))
      setStep(3)
      return
    }
    if (!experience) {
      setError(t("auth.errExperience"))
      setStep(3)
      return
    }
    if (!focus.length) {
      setError(t("auth.errFocus"))
      setStep(4)
      return
    }
    if (scheduleMode === "fixed" && !daysPerWeek) {
      setError(t("auth.errDays"))
      setStep(5)
      return
    }
    if (scheduleMode === "rotation" && (!workoutDays || !restDays)) {
      setError(t("auth.errDays"))
      setStep(5)
      return
    }
    if (!equipment) {
      setError(t("auth.errEquipment"))
      setStep(6)
      return
    }
    if (!isValidBodyweight(bodyweight)) {
      setError(t("auth.errBodyweight"))
      setStep(7)
      return
    }
    if (!memeMode) {
      setError(t("auth.errMeme"))
      setStep(8)
      return
    }
    if (!isValidEmail(email)) {
      setError(t("auth.errEmail"))
      return
    }
    if (!password || password.length < 6) {
      setError(t("auth.errPass"))
      return
    }
    setLoading(true)
    try {
      const questionnaire = {
        goal,
        experience,
        focus,
        scheduleMode,
        daysPerWeek: Number(scheduleMode === "rotation" ? workoutDays : daysPerWeek),
        workoutDays,
        restDays,
        equipment,
      }
      if (sessionMinutes) questionnaire.sessionMinutes = Number(sessionMinutes)
      const { user } = await signup(
        email.trim(),
        password,
        gender || null,
        name.trim(),
        normalizeLang(i18n.language),
        questionnaire,
        Number(bodyweight),
        bodyweightUnit,
        memeMode,
      )
      onAuth(user, "signup", { answers: questionnaire, generatePlan: generatePlan !== "no" })
    } catch (err) {
      setError(err?.status === 409 ? t("auth.errEmailTaken") : err.message)
      setSubmitFailed(true)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    setSubmitFailed(false)
    // Counts attempts, so failing twice with the same message shakes again.
    setShakeTick((n) => n + 1)
    if (mode === "login") {
      await handleLogin()
      return
    }
    if (step < STEP_COUNT) {
      handleNext()
      return
    }
    await handleSignup()
  }

  const isSignup = mode === "signup"
  const subtitleMap = {
    1: t("auth.subName"),
    2: t("auth.subGender"),
    3: t("auth.subGoal"),
    4: t("auth.subFocus"),
    5: t("auth.subSchedule"),
    6: t("auth.subEquipment"),
    7: t("auth.subBodyweight"),
    8: t("auth.subMeme"),
    9: t("auth.subSecure"),
  }
  const title = isSignup ? t("auth.titleSignup") : t("auth.titleLogin")
  const subtitle = !isSignup ? t("auth.subLogin") : subtitleMap[step]
  const errorAria = error ? { "aria-invalid": true, "aria-describedby": "auth-error" } : {}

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

        {isSignup && <SignupProgress step={step} total={STEP_COUNT} />}

        <section className="auth-hero">
          <h1 className="auth-hero-title">{title}</h1>
          <p ref={subtitleRef} tabIndex={-1} className="auth-hero-subtitle" aria-live="polite">{subtitle}</p>
        </section>

        <section className="auth-form-panel">
          {/* noValidate: the app owns the error text below the fields (and the
              shake), instead of the browser's floating validation bubble. */}
          <form ref={formRef} className="auth-form" onSubmit={handleSubmit} noValidate>
            {!isSignup ? (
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
            ) : step === 1 ? (
              <FloatingField
                label={t("auth.yourName")}
                hint={t("auth.namePh")}
                inputClassName="auth-input"
                {...errorAria}
                type="text"
                autoComplete="nickname"
                value={name}
                onChange={(e) => { setName(e.target.value); setError(null) }}
                maxLength={30}
                autoFocus
              />
            ) : step === 2 ? (
              optionField(t("auth.genderLabel"), (
                <div className="auth-options auth-options-row">
                  {GENDER_OPTIONS.map((option) => optionButton({
                    key: option.id,
                    selected: gender === option.id,
                    onClick: () => { setGender(option.id); setError(null) },
                    children: (
                      <span className="auth-option-inner auth-option-plain">
                        <strong>{t(`auth.${option.key}`)}</strong>
                      </span>
                    ),
                  }))}
                </div>
              ))
            ) : step === 3 ? (
              <>
                {optionField(t("auth.goalLabel"), (
                  <div className="auth-options">
                    {PRESET_GOALS.map((goalOption) => optionButton({
                      key: goalOption.id,
                      selected: goal === goalOption.id,
                      onClick: () => { setGoal(goalOption.id); setError(null) },
                      children: (
                        <span className="auth-option-inner">
                          <span className="auth-option-icon" aria-hidden="true">{goalOption.icon}</span>
                          <span>
                            <strong>{goalName(goalOption.id, lang)}</strong>
                            <small>{goalOption.tagline[lang] || goalOption.tagline.en}</small>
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
                      selected: experience === option.id,
                      onClick: () => { setExperience(option.id); setError(null) },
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
            ) : step === 4 ? (
              <>
                {optionField(t("auth.focusLabel"), (
                  <div className="auth-options auth-options-focus">
                    {PRESET_BODY_PARTS.map((part) => optionButton({
                      key: part.id,
                      selected: focus.includes(part.id),
                      onClick: () => toggleFocus(part.id),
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
            ) : step === 5 ? (
              <>
                {optionField(t("auth.scheduleModeLabel"), (
                  <div className="auth-options auth-options-row">
                    {SCHEDULE_MODES.map((modeOption) => (
                      optionButton({
                        key: modeOption,
                        selected: scheduleMode === modeOption,
                        onClick: () => { setScheduleMode(modeOption); setError(null) },
                        children: (
                          <span className="auth-option-inner">
                            <span>
                              <strong>{t(`schedule.mode${modeOption === "fixed" ? "Fixed" : "Rotation"}`)}</strong>
                              <small>{t(`schedule.mode${modeOption === "fixed" ? "Fixed" : "Rotation"}Hint`)}</small>
                            </span>
                          </span>
                        ),
                      })
                    ))}
                  </div>
                ))}
                {scheduleMode === "fixed" ? (
                  optionField(t("auth.daysLabel"), (
                    <div className="auth-options auth-options-row auth-options-days">
                      {QUESTIONNAIRE_DAYS.map((days) => optionButton({
                        key: days,
                        selected: daysPerWeek === days,
                        onClick: () => { setDaysPerWeek(days); setError(null) },
                        children: (
                          <span className="auth-option-inner auth-option-plain">
                            <strong>{t("questionnaire.daysOption", { count: days })}</strong>
                          </span>
                        ),
                      }))}
                    </div>
                  ))
                ) : (
                  <div className="auth-field">
                    <span className="auth-field-label">{t("auth.schedulePatternLabel")}</span>
                    <div className="auth-loop-steppers">
                      {stepperField(t("auth.workoutDaysLabel"), "workoutDays", workoutDays)}
                      {stepperField(t("auth.restDaysLabel"), "restDays", restDays)}
                    </div>
                    <div className="auth-loop-preview" aria-label={t("auth.loopPreviewLabel")}>
                      {loopPreview.map((cell) => (
                        <span
                          key={cell.key}
                          className={`auth-loop-cell${cell.kind === "rest" ? " is-rest" : ""}`}
                        >
                          {cell.label}
                        </span>
                      ))}
                    </div>
                    <p className="auth-field-hint">{t("auth.loopHint")}</p>
                  </div>
                )}
                {optionField(t("auth.sessionLabel"), (
                  <div className="auth-options auth-options-row">
                    {optionButton({
                      key: "session-no-preference",
                      selected: sessionMinutes === "",
                      onClick: () => { setSessionMinutes(""); setError(null) },
                      children: (
                        <span className="auth-option-inner auth-option-plain">
                          <strong>{t("questionnaire.noPreference")}</strong>
                        </span>
                      ),
                    })}
                    {QUESTIONNAIRE_SESSION_MINUTES.map((minutes) => optionButton({
                      key: minutes,
                      selected: sessionMinutes === minutes,
                      onClick: () => { setSessionMinutes(minutes); setError(null) },
                      children: (
                        <span className="auth-option-inner auth-option-plain">
                          <strong>{t("questionnaire.sessionOption", { count: minutes })}</strong>
                        </span>
                      ),
                    }))}
                  </div>
                ))}
              </>
            ) : step === 6 ? (
              optionField(t("auth.equipmentLabel"), (
                <div className="auth-options">
                  {PRESET_EQUIPMENT.map((equipmentOption) => optionButton({
                    key: equipmentOption.id,
                    selected: equipment === equipmentOption.id,
                    onClick: () => { setEquipment(equipmentOption.id); setError(null) },
                    children: (
                      <span className="auth-option-inner">
                        <span>
                          <strong>{equipmentName(equipmentOption.id, lang)}</strong>
                          <small>{t(`questionnaire.equipment.${equipmentOption.id}`)}</small>
                        </span>
                      </span>
                    ),
                  }))}
                </div>
              ))
            ) : step === 7 ? (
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
                  value={bodyweight}
                  onChange={(e) => { setBodyweight(e.target.value); setError(null) }}
                  autoFocus
                />
                {optionField(t("auth.bodyweightUnit"), (
                  <div className="auth-options auth-options-row">
                    {["kg", "lbs"].map((unit) => optionButton({
                      key: unit,
                      selected: bodyweightUnit === unit,
                      onClick: () => { setBodyweightUnit(unit); setError(null) },
                      children: (
                        <span className="auth-option-inner auth-option-plain">
                          <strong>{unit}</strong>
                        </span>
                      ),
                    }))}
                  </div>
                ))}
              </>
            ) : step === 8 ? (
              <>
                {optionField(t("auth.memePreference"), (
                  <div className="auth-options auth-options-row">
                    {MEME_PREFERENCE_OPTIONS.map((option) => optionButton({
                      key: option.id,
                      selected: memeMode === option.id,
                      onClick: () => { setMemeMode(option.id); setError(null) },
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
                  onChange={(e) => { setEmail(e.target.value); setError(null) }}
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
                  onChange={(e) => { setPassword(e.target.value); setError(null) }}
                />
                {optionField(t("auth.planLabel"), (
                  <div className="auth-options">
                    {optionButton({
                      key: "plan-yes",
                      selected: generatePlan === "yes",
                      onClick: () => { setGeneratePlan("yes"); setError(null) },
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
                      selected: generatePlan === "no",
                      onClick: () => { setGeneratePlan("no"); setError(null) },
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
            ) : step < STEP_COUNT ? (
              <div className="auth-step-row">
                {step > 1 && (
                  <Button variant="ghost" className="auth-step-back" onClick={handleBackStep}>
                    {t("auth.back")}
                  </Button>
                )}
                <Button
                  type="submit"
                  className="auth-submit auth-step-next"
                  disabled={(step === 1 && !isValidName(name)) || !stepAnswersComplete()}
                >
                  {t("auth.next")}
                </Button>
              </div>
            ) : (
              <div className="auth-step-row">
                <Button variant="ghost" className="auth-step-back" onClick={handleBackStep}>
                  {t("auth.back")}
                </Button>
                <Button
                  type="submit"
                  className="auth-submit auth-step-next"
                  disabled={loading}
                  failed={submitFailed}
                  retryLabel={t("common.retryFailed")}
                >
                  {loading ? t("auth.wait") : t("auth.signup")}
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
