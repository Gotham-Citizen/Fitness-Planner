// Styles
import "./Snackbar.css"

/**
 * Undo snackbar (atom). It floats above the page footer while a destructive
 * action is still reversible: the message on the left and a single Undo button
 * on the right. The caller owns the timeout, so the bar stays up until the
 * action is committed or undone.
 */
export const Snackbar = ({ message, actionLabel, onAction }) => (
  <div className="app-snackbar" role="status" aria-live="polite">
    <span className="app-snackbar__message">{message}</span>
    {actionLabel && onAction ? (
      <button type="button" className="app-snackbar__action" onClick={onAction}>
        {actionLabel}
      </button>
    ) : null}
  </div>
)
