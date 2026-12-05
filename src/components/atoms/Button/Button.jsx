import "./Button.css"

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
  className = "",
  type = "button",
  children,
  ...rest
}) => {
  // `failed` keeps the button clickable and swaps in `retryLabel`; the caller's
  // submit handler re-runs on the same click, so retrying needs no new wiring.
  const cls = [
    `${variant}-button`,
    size,
    tone,
    active ? "is-active" : "",
    failed ? "is-failed" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <button type={type} className={cls} {...rest}>
      {failed && retryLabel ? retryLabel : children}
    </button>
  )
}
