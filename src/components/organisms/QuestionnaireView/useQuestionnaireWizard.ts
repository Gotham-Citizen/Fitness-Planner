// React
import { useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

import type { LoopPreviewCell, QuestionnaireAnswers, QuestionnaireDraft } from "./questionnaireConfig"
import { LOOP_MAX, LOOP_MIN, STEP_COUNT } from "./questionnaireConfig"

// Utils
import { isValidBodyweight } from "../../../lib/bodyweight"

// Answers state for the training-goals survey retake.
/** What the wizard needs from the account page. */
export type UseQuestionnaireWizardArgs = {
  initialAnswers?: QuestionnaireAnswers | null
  onSave?: (answers: QuestionnaireAnswers) => unknown
}

/** Saved answers store numbers as strings; the form needs real numbers. */
const numberOf = (raw: unknown, fallback: number | null): number | null => {
  if (raw === null || raw === undefined || raw === "") return fallback
  const n = Number(raw)
  return Number.isFinite(n) ? n : fallback
}

export const useQuestionnaireWizard = ({ initialAnswers, onSave }: UseQuestionnaireWizardArgs) => {
  const { t } = useTranslation()
  const [step, setStep] = useState(1)
  // 保存失败后提交按钮变红并保持可点，点击即重新提交。
  const [saveFailed, setSaveFailed] = useState(false)
  const [answers, setAnswers] = useState<QuestionnaireDraft>(() => ({
    goal: initialAnswers?.goal || null,
    experience: initialAnswers?.experience || null,
    focus: initialAnswers?.focus?.length ? initialAnswers.focus : ["full-body"],
    scheduleMode: initialAnswers?.scheduleMode === "rotation" ? "rotation" : "fixed",
    daysPerWeek: numberOf(initialAnswers?.daysPerWeek, null),
    workoutDays: numberOf(initialAnswers?.workoutDays, 2) ?? 2,
    restDays: numberOf(initialAnswers?.restDays, 1) ?? 1,
    equipment: initialAnswers?.equipment || null,
    sessionMinutes: numberOf(initialAnswers?.sessionMinutes, null),
    bodyweight: initialAnswers?.bodyweight != null ? String(initialAnswers.bodyweight) : "",
    bodyweightUnit: initialAnswers?.bodyweightUnit || "kg",
    generatePlan: false,
  }))

  const select = (field: keyof QuestionnaireDraft, value: string | number | null) => {
    setAnswers((prev) => ({ ...prev, [field]: value }))
  }

  // "General / full body" is exclusive; selecting another area clears it,
  // and clearing the last area restores the general option.
  const toggleFocus = (partId: string) => {
    setAnswers((prev) => {
      const current = prev.focus || ["full-body"]
      if (partId === "full-body") return { ...prev, focus: ["full-body"] }
      const selected = current.filter((part) => part !== "full-body")
      const next = selected.includes(partId)
        ? selected.filter((part) => part !== partId)
        : [...selected, partId]
      return { ...prev, focus: next.length ? next : ["full-body"] }
    })
  }

  const stepAnswersComplete = () => {
    if (step === 1) return Boolean(answers.goal)
    if (step === 2) return (answers.focus || []).length > 0
    if (step === 3) return Boolean(answers.experience)
    if (step === 4) return answers.scheduleMode === "rotation"
      ? Boolean(answers.workoutDays && answers.restDays)
      : Boolean(answers.daysPerWeek)
    if (step === 5) return Boolean(answers.equipment)
    if (step === 6) return Boolean(answers.sessionMinutes !== undefined)
    if (step === 7) return isValidBodyweight(answers.bodyweight)
    return false
  }

  const handleNext = () => {
    if (step < STEP_COUNT && stepAnswersComplete()) {
      setStep(step + 1)
    }
  }

  const handleSave = async () => {
    const {
      goal, experience, focus, scheduleMode, daysPerWeek, workoutDays, restDays,
      equipment, sessionMinutes, bodyweight, bodyweightUnit, generatePlan,
    } = answers
    if (!goal || !experience || !equipment) return
    if (scheduleMode === "fixed" ? !daysPerWeek : (!workoutDays || !restDays)) return
    if (!isValidBodyweight(bodyweight)) return
    setSaveFailed(false)
    try {
      await onSave?.({
        goal,
        experience,
        focus,
        scheduleMode,
        daysPerWeek: Number(scheduleMode === "rotation" ? workoutDays : daysPerWeek),
        workoutDays,
        restDays,
        equipment,
        sessionMinutes,
        bodyweight: Number(bodyweight),
        bodyweightUnit,
        generatePlan,
      })
    } catch {
      // 错误已由 handleUpdateQuestionnaire 的 showError 显示；
      // 保存按钮保持红色可点，点击即重试。
      setSaveFailed(true)
    }
  }

  const changeLoopPart = (field: "workoutDays" | "restDays", delta: number) => {
    setAnswers((prev) => ({
      ...prev,
      [field]: Math.min(LOOP_MAX, Math.max(LOOP_MIN, prev[field] + delta)),
    }))
  }

  // One repeating cycle laid out across a week: workout days then rest days.
  const loopPreview: LoopPreviewCell[] = Array.from({ length: 7 }, (_, index: number) => {
    const position = index % (answers.workoutDays + answers.restDays)
    return position < answers.workoutDays
      ? { key: index, kind: "workout", label: `${t("questionnaire.workoutShort")}${position + 1}` }
      : { key: index, kind: "rest", label: t("questionnaire.restShort") }
  })

  return {
    step,
    setStep,
    answers,
    setAnswers,
    saveFailed,
    select,
    toggleFocus,
    stepAnswersComplete,
    handleNext,
    changeLoopPart,
    loopPreview,
    handleSave,
  }
}
