// React
import { useCallback, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

import { isValidName,LOOP_MAX, LOOP_MIN, type ScheduleMode, STEP_COUNT } from "./authSignupConfig"

// Utils
import { signup } from "../../../lib/api"
import { isValidBodyweight } from "../../../lib/bodyweight"
import type { PlanAnswers } from "../../../lib/presets"
import { normalizeLang } from "../../../utils/locale"
import { isValidEmail } from "../../../utils/validation"

// Types
import type { User } from "../../../types/user"

/** What the signup wizard needs from the auth view. */
export type SignupFormArgs = {
  email: string
  password: string
  onAuth: (
    authedUser: User,
    mode?: string,
    options?: { generatePlan?: boolean; answers?: PlanAnswers },
  ) => Promise<void>
  focusStepHeading: () => void
}

// Signup wizard state. The training-goal survey (goal, experience, days,
// session length, equipment, starter-plan choice) is collected as tap-to-select
// option cards and saved with the account at creation.
// onAuth(token, user, "signup", { answers, generatePlan }) hands the answers to
// the app so a starter plan can be generated right after signup.
export const useSignupForm = ({ email, password, onAuth, focusStepHeading }: SignupFormArgs) => {
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)

  const [step, setStep] = useState(1)
  const [name, setName] = useState("")
  const [gender, setGender] = useState("")
  const [goal, setGoal] = useState("")
  const [experience, setExperience] = useState("")
  const [focus, setFocus] = useState(["full-body"])
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>("fixed")
  const [daysPerWeek, setDaysPerWeek] = useState<string | number>("")
  const [workoutDays, setWorkoutDays] = useState(2)
  const [restDays, setRestDays] = useState(1)
  const [sessionMinutes, setSessionMinutes] = useState<string | number>("")
  const [equipment, setEquipment] = useState("")
  const [bodyweight, setBodyweight] = useState("")
  const [bodyweightUnit, setBodyweightUnit] = useState("kg")
  const [generatePlan, setGeneratePlan] = useState("yes")
  const [memeMode, setMemeMode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  // After a failed request the submit button stays red and clickable, and its
  // label becomes "that failed, tap to retry".
  const [submitFailed, setSubmitFailed] = useState(false)

  const clearError = useCallback(() => setError(null), [])

  // Back to step 1 with no leftover error when the mode is switched.
  const restart = () => {
    setStep(1)
    setError(null)
    setSubmitFailed(false)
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

  const goNext = () => {
    setError(null)
    if (!validateStep()) return
    setStep((s) => Math.min(STEP_COUNT, s + 1))
    focusStepHeading()
  }

  const goBack = () => {
    setError(null)
    setStep((s) => Math.max(1, s - 1))
    focusStepHeading()
  }

  // "General / full body" is exclusive; selecting another area clears it,
  // and clearing the last area restores the general option.
  const toggleFocus = (partId: string) => {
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

  const changeLoopPart = (field: "workoutDays" | "restDays", delta: number) => {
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

  const submit = async () => {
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
        sessionMinutes: sessionMinutes === "" ? undefined : Number(sessionMinutes),
        workoutDays,
        restDays,
        equipment,
      }
      const { user } = await signup(
        email.trim(),
        password,
        gender || null,
        name.trim(),
        lang,
        questionnaire,
        Number(bodyweight),
        bodyweightUnit,
        memeMode,
      )
      onAuth(user, "signup", { answers: questionnaire, generatePlan: generatePlan !== "no" })
    } catch (err) {
      // The API answers in English; keep signup failures in the UI language.
      setError(err?.status === 409 ? t("auth.errEmailTaken") : t("auth.errRequest"))
      setSubmitFailed(true)
    } finally {
      setLoading(false)
    }
  }

  return {
    t,
    lang,
    step,
    name,
    setName,
    gender,
    setGender,
    goal,
    setGoal,
    experience,
    setExperience,
    focus,
    toggleFocus,
    scheduleMode,
    setScheduleMode,
    daysPerWeek,
    setDaysPerWeek,
    workoutDays,
    restDays,
    changeLoopPart,
    sessionMinutes,
    setSessionMinutes,
    equipment,
    setEquipment,
    bodyweight,
    setBodyweight,
    bodyweightUnit,
    setBodyweightUnit,
    generatePlan,
    setGeneratePlan,
    memeMode,
    setMemeMode,
    error,
    loading,
    submitFailed,
    clearError,
    restart,
    stepAnswersComplete,
    goNext,
    goBack,
    loopPreview,
    submit,
  }
}

/** The wizard's state and actions, as every step component receives them. */
export type SignupForm = ReturnType<typeof useSignupForm>
