// React
import type { ReactNode } from "react"

// Styles
import "./Snackbar.css"

export type SnackbarProps = {
  /** The line on the left: what was done, and that it can still be undone. */
  message?: ReactNode
  /** Label of the single action button; without it the bar is a plain notice. */
  actionLabel?: ReactNode
  onAction?: () => void
}

/**
 * Undo snackbar (atom). It floats above the page footer while a destructive
 * action is still reversible: the message on the left and a single Undo button
 * on the right. The caller owns the timeout, so the bar stays up until the
 * action is committed or undone.
 */
export const Snackbar = ({ message, actionLabel, onAction }: SnackbarProps) => (
  <div className="app-snackbar" role="status" aria-live="polite">
    <span className="app-snackbar__message">{message}</span>
    {actionLabel && onAction ? (
      <button type="button" className="app-snackbar__action" onClick={onAction}>
        {actionLabel}
      </button>
    ) : null}
  </div>
)
