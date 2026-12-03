// Styles
import "./Toast.css"

/**
 * Transient notification (atom). Rises 28px and fades in over 260ms, holds for
 * 1.2s, then fades out; see useToast for the timing. It sits above the tab bar
 * and ignores pointer events, so it never covers the main content.
 */
export const Toast = ({ toast }) => {
  if (!toast) return null
  return (
    <div
      key={toast.id}
      className={`app-toast${toast.leaving ? " is-leaving" : ""}`}
      role="status"
      aria-live="polite"
    >
      {toast.message}
    </div>
  )
}
