/** Inline form error line (`.account-inline-error`). Renders nothing when empty.
 * `role="alert"` so a failed save is announced, not only shown. */
export const FieldError = ({ error }) => {
  if (!error) return null
  return <p className="account-inline-error" role="alert">{error}</p>
}
