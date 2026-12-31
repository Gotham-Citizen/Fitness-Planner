// Libraries
import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

// Styles
import "./geometric.css"
import "./AppShell.css"

/** The shell's slots: header, body, tab bar, overlays and the error toast. */
export type AppShellProps = {
  header?: ReactNode
  body?: ReactNode
  tabBar?: ReactNode
  overlays?: ReactNode
  /** Toast text; nothing is shown while it is empty. */
  error?: string | null
  onDismissError?: () => void
  dismissErrorLabel?: string
}

/**
 * Root page shell (template). Layout only — no route data fetching.
 * Slots: header, body (a *Template output incl. .app-body),
 * tabBar, overlays (modals), error (toast text).
 */
export const AppShell = ({
  header,
  body,
  tabBar,
  overlays,
  error,
  onDismissError,
  dismissErrorLabel = "Dismiss error",
}: AppShellProps) => {
  const { t } = useTranslation()
  return (
    <div className="app">
      <a className="skip-link" href="#main-content">{t("common.skipToContent")}</a>
      {/* Aura backdrop: only the Sakura Fields palette shows it (styles gate
          on the theme), and it paints behind every shell slot. */}
      <div className="aura" aria-hidden="true">
        <div className="aura-layer aura-layer-1" />
        <div className="aura-layer aura-layer-2" />
        <div className="aura-layer aura-layer-3" />
        <div className="aura-layer aura-layer-4" />
      </div>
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
