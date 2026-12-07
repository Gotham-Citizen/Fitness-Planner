// Styles
import "./Toast.css"

/**
 * Transient notification (atom). Rises 28px and fades in over 260ms, holds for
 * 1.2s, then fades out; see useToast for the timing. It sits above the tab bar
 * and ignores pointer events, so it never covers the main content.
 */
export type ToastMessage = {
  id: number
  message: string
  /** Set while the exit transition runs, before the toast unmounts. */
  leaving: boolean
}

type ToastProps = {
  toast?: ToastMessage | null
}

export const Toast = ({ toast }: ToastProps) => {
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
