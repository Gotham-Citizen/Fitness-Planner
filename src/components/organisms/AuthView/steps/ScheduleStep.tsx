// Libraries
import { useTranslation } from "react-i18next"

// Components
import { optionButton, optionField } from "../authOptionParts"
import { LOOP_MAX, LOOP_MIN, SCHEDULE_MODES } from "../authSignupConfig"
import type { SignupForm } from "../useSignupForm"

// Utils
import { QUESTIONNAIRE_DAYS, QUESTIONNAIRE_SESSION_MINUTES } from "../../../../lib/presets/index"

/** The wizard state this step reads. */
export type ScheduleStepProps = { form: SignupForm }

// Survey step 5: weekly schedule (fixed days or a rotation loop) + session length.
export const ScheduleStep = ({ form }: ScheduleStepProps) => {
  const { t } = useTranslation()

  const stepperField = (label: string, field: "workoutDays" | "restDays", value: number) => (
    <div className="auth-stepper-row">
      <span className="auth-field-label">{label}</span>
      <div className="auth-stepper">
        <button
          type="button"
          className="auth-stepper-button"
          onClick={() => form.changeLoopPart(field, -1)}
          disabled={value <= LOOP_MIN}
          aria-label={`${t("auth.stepperMinus")} ${label}`}
        >
          −
        </button>
        <span className="auth-stepper-value" aria-live="polite">{value}</span>
        <button
          type="button"
          className="auth-stepper-button"
          onClick={() => form.changeLoopPart(field, 1)}
          disabled={value >= LOOP_MAX}
          aria-label={`${t("auth.stepperPlus")} ${label}`}
        >
          +
        </button>
      </div>
    </div>
  )

  return (
    <>
      {optionField(t("auth.scheduleModeLabel"), (
        <div className="auth-options auth-options-row">
          {SCHEDULE_MODES.map((modeOption) => (
            optionButton({
              key: modeOption,
              selected: form.scheduleMode === modeOption,
              onClick: () => { form.setScheduleMode(modeOption); form.clearError() },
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
      {form.scheduleMode === "fixed" ? (
        optionField(t("auth.daysLabel"), (
          <div className="auth-options auth-options-row auth-options-days">
            {QUESTIONNAIRE_DAYS.map((days) => optionButton({
              key: days,
              selected: form.daysPerWeek === days,
              onClick: () => { form.setDaysPerWeek(days); form.clearError() },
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
            {stepperField(t("auth.workoutDaysLabel"), "workoutDays", form.workoutDays)}
            {stepperField(t("auth.restDaysLabel"), "restDays", form.restDays)}
          </div>
          <div className="auth-loop-preview" aria-label={t("auth.loopPreviewLabel")}>
            {form.loopPreview.map((cell) => (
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
            selected: form.sessionMinutes === "",
            onClick: () => { form.setSessionMinutes(""); form.clearError() },
            children: (
              <span className="auth-option-inner auth-option-plain">
                <strong>{t("questionnaire.noPreference")}</strong>
              </span>
            ),
          })}
          {QUESTIONNAIRE_SESSION_MINUTES.map((minutes) => optionButton({
            key: minutes,
            selected: form.sessionMinutes === minutes,
            onClick: () => { form.setSessionMinutes(minutes); form.clearError() },
            children: (
              <span className="auth-option-inner auth-option-plain">
                <strong>{t("questionnaire.sessionOption", { count: minutes })}</strong>
              </span>
            ),
          }))}
        </div>
      ))}
    </>
  )
}
