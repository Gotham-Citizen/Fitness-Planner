// React
import { useEffect } from "react"

// Libraries
import { useTranslation } from "react-i18next"

import { QuestionnaireChoiceSteps } from "./QuestionnaireChoiceSteps"
import { type QuestionnaireAnswers,STEP_COUNT } from "./questionnaireConfig"
import { QuestionnaireFinalSteps } from "./QuestionnaireFinalSteps"
import { useQuestionnaireWizard } from "./useQuestionnaireWizard"
// Components
import { Button, SignupProgress } from "../../atoms"

// Utils
import { normalizeLang } from "../../../utils/index"

// Styles
import "./QuestionnaireView.css"

/**
 * Training-goals survey retake (opened from Account → Goals).
 * Uses the same tap-to-select option cards as the signup wizard
 * for visual consistency.
 */
export const QuestionnaireView = ({
  initialAnswers = null,
  saving = false,
  error = null,
  onSave,
  onBack,
}: {
  /** Prefills the wizard from the saved answers, if any. */
  initialAnswers?: QuestionnaireAnswers | null
  saving?: boolean
  error?: string | null
  onSave?: (answers: QuestionnaireAnswers) => unknown
  onBack?: () => void
}) => {
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)
  const wizard = useQuestionnaireWizard({ initialAnswers, onSave })
  const { step, setStep, answers, setAnswers, select, toggleFocus, loopPreview, changeLoopPart } = wizard

  // Esc：第 1 步退出问卷；后续步骤回到上一步。
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" && event.key !== "Esc") return
      // 忽略输入法组合、带修饰键的组合，以及正在保存时。
      if (event.isComposing) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (saving) return
      event.preventDefault()
      if (step > 1) {
        setStep((s) => Math.max(1, s - 1))
      } else if (onBack) {
        onBack()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [onBack, saving, step, setStep])

  return (
    <section className="questionnaire">
      {/* Same single-line progress as signup, in the same place: above the
          title, so the retake reads as the same wizard. */}
      <SignupProgress step={step} total={STEP_COUNT} />

      <header className="questionnaire-header">
        <h2 className="questionnaire-title">{t("questionnaire.title")}</h2>
        <p className="questionnaire-subtitle">{t("questionnaire.subtitleEdit")}</p>
      </header>

      <div className="questionnaire-panel">
        {step < 7 ? (
          <QuestionnaireChoiceSteps
            step={step}
            answers={answers}
            lang={lang}
            select={select}
            toggleFocus={toggleFocus}
            changeLoopPart={changeLoopPart}
            loopPreview={loopPreview}
          />
        ) : (
          <QuestionnaireFinalSteps
            step={step}
            answers={answers}
            setAnswers={setAnswers}
            select={select}
            error={error}
          />
        )}
      </div>

      <div className="questionnaire-nav">
        {step > 1 && (
          <Button variant="ghost" className="auth-step-back" onClick={() => setStep((s) => Math.max(1, s - 1))}>
            {t("auth.back")}
          </Button>
        )}
        {onBack && step === 1 && (
          <Button variant="ghost" className="auth-step-back" onClick={onBack}>
            {t("questionnaire.backToAccount")}
          </Button>
        )}
        {step < STEP_COUNT && (
          <Button
            type="button"
            className="auth-submit auth-step-next"
            disabled={!wizard.stepAnswersComplete()}
            onClick={wizard.handleNext}
          >
            {t("auth.next")}
          </Button>
        )}
        {step === STEP_COUNT && (
          <Button
            type="button"
            className="auth-submit auth-step-next"
            disabled={saving}
            onClick={wizard.handleSave}
            failed={wizard.saveFailed}
            retryLabel={t("common.retryFailed")}
          >
            {saving ? t("questionnaire.saving") : t("questionnaire.save")}
          </Button>
        )}
      </div>
    </section>
  )
}
