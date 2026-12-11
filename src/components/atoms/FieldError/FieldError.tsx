/** Inline form error line (`.account-inline-error`). Renders nothing when empty.
 * `role="alert"` so a failed save is announced, not only shown. */
type FieldErrorProps = {
  /** Message to show; an empty value renders nothing. */
  error?: string | null
}

export const FieldError = ({ error }: FieldErrorProps) => {
  if (!error) return null
  return <p className="account-inline-error" role="alert">{error}</p>
}
