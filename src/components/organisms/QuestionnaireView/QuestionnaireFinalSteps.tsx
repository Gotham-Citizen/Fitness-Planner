// Libraries
import { useTranslation } from "react-i18next"
import type { ChangeEvent, Dispatch, ReactNode, SetStateAction } from "react"

// Components
import { TextInput } from "../../atoms/index"
import type { QuestionnaireDraft } from "./questionnaireConfig"

type OptionButtonArgs = {
  key: string | number
  selected: boolean
  onClick: () => void
  children: ReactNode
  className?: string
}

/** What the bodyweight and plan steps receive from the wizard. */
export type QuestionnaireFinalStepsProps = {
  step: number
  answers: QuestionnaireDraft
  setAnswers: Dispatch<SetStateAction<QuestionnaireDraft>>
  select: (field: keyof QuestionnaireDraft, value: string | number | null) => void
  error?: string | null
}

const optionButton = ({ key: optionKey, selected, onClick, children, className = "" }: OptionButtonArgs) => (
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

const optionField = (labelText: string, children: ReactNode) => (
  <div className="auth-field">
    <span className="auth-field-label">{labelText}</span>
    {children}
  </div>
)

// Step 7: bodyweight + unit. Step 8: generate a starter plan or not.
export const QuestionnaireFinalSteps = ({
  step,
  answers,
  setAnswers,
  select,
  error,
}: QuestionnaireFinalStepsProps) => {
  const { t } = useTranslation()

  if (step === 7) {
    return (
      <>
        <label className="auth-label">
          {t("questionnaire.bodyweightLabel")}
          <TextInput
            className="auth-input"
            type="number"
            inputMode="decimal"
            min={20}
            max={400}
            step="0.1"
            value={answers.bodyweight}
            onChange={(e: ChangeEvent<HTMLInputElement>) => select("bodyweight", e.target.value)}
            placeholder={t("questionnaire.bodyweightPh")}
            autoFocus
          />
        </label>
        {optionField(t("questionnaire.bodyweightUnit"), (
          <div className="auth-options auth-options-row">
            {["kg", "lbs"].map((unit) => optionButton({
              key: unit,
              selected: answers.bodyweightUnit === unit,
              onClick: () => select("bodyweightUnit", unit),
              children: (
                <span className="auth-option-inner auth-option-plain">
                  <strong>{unit}</strong>
                </span>
              ),
            }))}
          </div>
        ))}
        <p className="auth-field-hint">{t("questionnaire.bodyweightHint")}</p>
      </>
    )
  }

  return (
    <div className="questionnaire-generate">
      <div className="auth-options">
        {optionButton({
          key: "generate-yes",
          selected: answers.generatePlan,
          onClick: () => setAnswers((prev) => ({ ...prev, generatePlan: true })),
          children: (
            <span className="auth-option-inner">
              <span>
                <strong>{t("questionnaire.generateYes")}</strong>
                <small>{t("questionnaire.generateYesDesc", { count: answers.daysPerWeek || 3 })}</small>
              </span>
            </span>
          ),
        })}
        {optionButton({
          key: "generate-no",
          selected: answers.generatePlan === false,
          onClick: () => setAnswers((prev) => ({ ...prev, generatePlan: false })),
          children: (
            <span className="auth-option-inner">
              <span>
                <strong>{t("questionnaire.generateNo")}</strong>
                <small>{t("questionnaire.generateNoDesc")}</small>
              </span>
            </span>
          ),
        })}
      </div>
      <p className="questionnaire-note">{t("questionnaire.planNote")}</p>
      {error && <div className="questionnaire-error">{error}</div>}
    </div>
  )
}
