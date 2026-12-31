// React
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react"

// Styles
import "./Button.css"

export type ButtonVariant = "primary" | "ghost" | "nav" | "secondary" | "icon"

export type ButtonProps = {
  variant?: ButtonVariant
  /** Extra class applied alongside `${variant}-button` (e.g. `small`). */
  size?: string | null
  /** Tone modifier (e.g. `danger-text`). */
  tone?: string | null
  active?: boolean
  /** A submit that failed: red frame, one shake, still clickable to retry. */
  failed?: boolean
  /** Label swapped in while `failed` is set. */
  retryLabel?: ReactNode
  /** Work in flight: disable, hide the label and show a small spinner. */
  loading?: boolean
  className?: string
  type?: "button" | "submit" | "reset"
  children?: ReactNode
  ref?: Ref<HTMLButtonElement>
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "className" | "children">

/**
 * Shared button primitive (atom). Class-preserving wrapper over the
 * global button styles. Variants map to `${variant}-button`:
 * `primary` | `ghost` | `nav` | `secondary` | `icon`.
 * Component-specific buttons (`.brand`, `.tabbar-button`, `.journal-day`,
 * `.account-row-edit-btn`, …) stay in their own components.
 */
export const Button = ({
  variant = "primary",
  size = null,
  tone = null,
  active = false,
  failed = false,
  retryLabel = null,
  loading = false,
  className = "",
  type = "button",
  children,
  ...rest
}: ButtonProps) => {
  // `failed` keeps the button clickable and swaps in `retryLabel`; the caller's
  // submit handler re-runs on the same click, so retrying needs no new wiring.
  const cls = [
    `${variant}-button`,
    size,
    tone,
    active ? "is-active" : "",
    failed ? "is-failed" : "",
    loading ? "is-loading" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <button
      {...rest}
      type={type}
      className={cls}
      aria-busy={loading || undefined}
      disabled={loading || rest.disabled}
    >
      {loading ? (
        <>
          <span className="button-loading-label">{children}</span>
          <span className="button-spinner" aria-hidden="true" />
        </>
      ) : failed && retryLabel ? retryLabel : children}
    </button>
  )
}
