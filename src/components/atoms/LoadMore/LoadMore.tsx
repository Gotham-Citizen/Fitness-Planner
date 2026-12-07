// Styles
import "./LoadMore.css"

/**
 * Fixed-height footer for infinite lists: shows a small spinner while the
 * next page loads, or a retry button after a failure. The height is reserved
 * even when idle so the grid never jumps when the spinner appears.
 */
export const LoadMore = ({
  loading = false,
  error = null,
  onRetry,
  loadingLabel,
  retryLabel,
}: {
  loading?: boolean
  error?: Error | null
  onRetry?: () => void
  loadingLabel?: string
  retryLabel?: string
}) => {
  return (
    <div className="movement-load-more" aria-live="polite">
      {error ? (
        <button type="button" className="movement-load-retry" onClick={onRetry}>
          {retryLabel}
        </button>
      ) : loading ? (
        <>
          <span className="spinner" aria-hidden="true"></span>
          {loadingLabel ? <span className="visually-hidden">{loadingLabel}</span> : null}
        </>
      ) : null}
    </div>
  )
}
