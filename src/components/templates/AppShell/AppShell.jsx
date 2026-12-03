// Styles
import "./geometric.css"
import "./AppShell.css"

/**
 * Root page shell (template). Layout only — no route data fetching.
 * Slots: header, body (a *Template output incl. .app-body),
 * tabBar, overlays (modals), error (toast text).
 */
export const AppShell = ({ header, body, tabBar, overlays, error, onDismissError, dismissErrorLabel = "Dismiss error" }) => {
  return (
    <div className="app">
      {header}
      {body}
      {tabBar}
      {overlays}
      {error && (
        <div className="error-toast" role="alert">
          <span className="error-toast-icon" aria-hidden="true">⚠</span>
          <span className="error-toast-text">{error}</span>
          <button
            className="error-toast-dismiss"
            type="button"
            aria-label={dismissErrorLabel}
            onClick={onDismissError}
          >
            ×
          </button>
        </div>
      )}
    </div>
  )
}
