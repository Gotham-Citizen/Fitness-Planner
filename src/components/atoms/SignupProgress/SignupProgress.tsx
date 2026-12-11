// Libraries
import { useTranslation } from "react-i18next"

// Styles
import "./SignupProgress.css"

/**
 * Single-line signup progress. Segments are decorative; the progressbar role
 * carries the localized step information for screen readers.
 */
type SignupProgressProps = {
  /** 1-based current step. */
  step: number
  /** Total number of steps. */
  total: number
}

export const SignupProgress = ({ step, total }: SignupProgressProps) => {
  // Hooks
  const { t } = useTranslation()

  return (
    <div
      className="auth-progress"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={step}
      aria-label={t("auth.stepOf", { n: step, total })}
    >
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`auth-progress-segment${i < step ? " is-reached" : ""}`} aria-hidden="true" />
      ))}
    </div>
  )
}
