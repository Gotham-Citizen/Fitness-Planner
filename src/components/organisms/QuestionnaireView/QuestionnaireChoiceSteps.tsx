// React
import { useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

// Components
import { NumberWheelSheet } from "../../molecules/index"
import type { LoopPreviewCell, QuestionnaireDraft } from "./questionnaireConfig"
import { EXPERIENCE_OPTIONS, LOOP_MAX, LOOP_MIN, SCHEDULE_MODES } from "./questionnaireConfig"

// Utils
import {
  bodyPartName,
  equipmentName,
  goalName,
  PRESET_BODY_PARTS,
  PRESET_EQUIPMENT,
  PRESET_GOALS,
  QUESTIONNAIRE_DAYS,
  QUESTIONNAIRE_SESSION_MINUTES,
} from "../../../lib/presets/index"

// Tap-to-select option card — mirrors the signup wizard's auth-option
type OptionButtonArgs = {
  key: string | number
  selected: boolean
  onClick: () => void
  children: ReactNode
  className?: string
}

/** What the choice steps receive from the wizard. */
export type QuestionnaireChoiceStepsProps = {
  step: number
  answers: QuestionnaireDraft
  lang: string
  select: (field: keyof QuestionnaireDraft, value: string | number | null) => void
  toggleFocus: (partId: string) => void
  changeLoopPart: (field: "workoutDays" | "restDays", delta: number) => void
  loopPreview: LoopPreviewCell[]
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

// Field label above a group of option cards
const optionField = (labelText: string, children: ReactNode) => (
  <div className="auth-field">
    <span className="auth-field-label">{labelText}</span>
    {children}
  </div>
)

// Steps 1–6: goal, focus areas, experience, schedule, equipment, session length.
export const QuestionnaireChoiceSteps = ({
  step,
  answers,
  lang,
  select,
  toggleFocus,
  changeLoopPart,
  loopPreview,
}: QuestionnaireChoiceStepsProps) => {
  const { t } = useTranslation()
  const [daysSheetOpen, setDaysSheetOpen] = useState(false)

  const stepperField = (label: string, field: "workoutDays" | "restDays", value: number) => (
    <div className="auth-stepper-row">
      <span className="auth-field-label">{label}</span>
      <div className="auth-stepper">
        <button
          type="button"
          className="auth-stepper-button"
          onClick={() => changeLoopPart(field, -1)}
          disabled={value <= LOOP_MIN}
          aria-label={`${t("questionnaire.stepperMinus")} ${label}`}
        >
          −
        </button>
        <span className="auth-stepper-value" aria-live="polite">{value}</span>
        <button
          type="button"
          className="auth-stepper-button"
          onClick={() => changeLoopPart(field, 1)}
          disabled={value >= LOOP_MAX}
          aria-label={`${t("questionnaire.stepperPlus")} ${label}`}
        >
          +
        </button>
      </div>
    </div>
  )

  if (step === 1) {
    return optionField(t("questionnaire.goalLabel"), (
      <div className="auth-options">
        {PRESET_GOALS.map((goalOption) => optionButton({
          key: goalOption.id,
          selected: answers.goal === goalOption.id,
          onClick: () => select("goal", goalOption.id),
          children: (
            <span className="auth-option-inner">
              <span className="auth-option-icon" aria-hidden="true">{goalOption.icon}</span>
              <span>
                <strong>{goalName(goalOption.id, lang)}</strong>
                <small>{(goalOption.tagline as Record<string, string>)[lang] || goalOption.tagline.en}</small>
              </span>
            </span>
          ),
        }))}
      </div>
    ))
  }

  if (step === 2) {
    return (
      <>
        {optionField(t("questionnaire.focusLabel"), (
          <div className="auth-options auth-options-focus">
            {PRESET_BODY_PARTS.map((part) => optionButton({
              key: part.id,
              selected: answers.focus.includes(part.id),
              onClick: () => toggleFocus(part.id),
              children: (
                <span className="auth-option-inner auth-option-plain">
                  <strong>{bodyPartName(part.id, lang)}</strong>
                </span>
              ),
            }))}
          </div>
        ))}
        <p className="auth-field-hint">{t("questionnaire.focusHint")}</p>
      </>
    )
  }

  if (step === 3) {
    return optionField(t("questionnaire.experienceLabel"), (
      <div className="auth-options">
        {EXPERIENCE_OPTIONS.map((option) => optionButton({
          key: option.id,
          selected: answers.experience === option.id,
          onClick: () => select("experience", option.id),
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
    ))
  }

  if (step === 4) {
    return (
      <>
        {optionField(t("questionnaire.scheduleModeLabel"), (
          <div className="auth-options auth-options-row">
            {SCHEDULE_MODES.map((modeOption) => (
              optionButton({
                key: modeOption,
                selected: answers.scheduleMode === modeOption,
                onClick: () => select("scheduleMode", modeOption),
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
        {answers.scheduleMode === "fixed" ? (
          optionField(t("questionnaire.daysLabel"), (
            <>
              <button
                type="button"
                className={`auth-option auth-option-picker${answers.daysPerWeek ? " is-selected" : ""}`}
                onClick={() => setDaysSheetOpen(true)}
                aria-haspopup="dialog"
              >
                <span className="auth-option-inner auth-option-plain auth-picker-value">
                  <strong>
                    {answers.daysPerWeek
                      ? t("questionnaire.daysOption", { count: answers.daysPerWeek })
                      : "—"}
                  </strong>
                </span>
                <span className="auth-picker-chevron" aria-hidden="true">›</span>
              </button>
              {daysSheetOpen ? (
                <NumberWheelSheet
                  label={t("questionnaire.daysLabel")}
                  values={QUESTIONNAIRE_DAYS}
                  value={answers.daysPerWeek ?? QUESTIONNAIRE_DAYS[0]}
                  formatValue={(days) => t("questionnaire.daysOption", { count: days })}
                  onChange={(days) => select("daysPerWeek", days)}
                  onClose={() => setDaysSheetOpen(false)}
                />
              ) : null}
            </>
          ))
        ) : (
          <div className="auth-field">
            <span className="auth-field-label">{t("questionnaire.schedulePatternLabel")}</span>
            <div className="auth-loop-steppers">
              {stepperField(t("questionnaire.workoutDaysLabel"), "workoutDays", answers.workoutDays)}
              {stepperField(t("questionnaire.restDaysLabel"), "restDays", answers.restDays)}
            </div>
            <div className="auth-loop-preview" aria-label={t("questionnaire.loopPreviewLabel")}>
              {loopPreview.map((cell) => (
                <span
                  key={cell.key}
                  className={`auth-loop-cell${cell.kind === "rest" ? " is-rest" : ""}`}
                >
                  {cell.label}
                </span>
              ))}
            </div>
            <p className="auth-field-hint">{t("questionnaire.loopHint")}</p>
          </div>
        )}
      </>
    )
  }

  if (step === 5) {
    return optionField(t("questionnaire.equipmentLabel"), (
      <div className="auth-options">
        {PRESET_EQUIPMENT.map((equipmentOption) => optionButton({
          key: equipmentOption.id,
          selected: answers.equipment === equipmentOption.id,
          onClick: () => select("equipment", equipmentOption.id),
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
  }

  return optionField(t("questionnaire.sessionLabel"), (
    <div className="auth-options auth-options-row">
      {optionButton({
        key: "session-no-preference",
        selected: answers.sessionMinutes === null,
        onClick: () => select("sessionMinutes", null),
        children: (
          <span className="auth-option-inner auth-option-plain">
            <strong>{t("questionnaire.noPreference")}</strong>
          </span>
        ),
      })}
      {QUESTIONNAIRE_SESSION_MINUTES.map((minutes) => optionButton({
        key: minutes,
        selected: answers.sessionMinutes === minutes,
        onClick: () => select("sessionMinutes", minutes),
        children: (
          <span className="auth-option-inner auth-option-plain">
            <strong>{t("questionnaire.sessionOption", { count: minutes })}</strong>
          </span>
        ),
      }))}
    </div>
  ))
}
