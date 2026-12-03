// React
import { useCallback, useEffect, useRef, useState } from "react"

/**
 * App-level error toast state. The timer is owned here so every showError
 * caller shares one dismiss cycle and the timeout is cleared on unmount.
 */
export const useTransientError = () => {
  // State
  const [error, setError] = useState(null)
  const errorTimerRef = useRef(null)

  // Actions
  const showError = useCallback((msg) => {
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current)
    if (msg) {
      setError(msg)
      errorTimerRef.current = setTimeout(() => setError(null), 5000)
    } else {
      setError(null)
    }
  }, [])

  const clearError = useCallback(() => setError(null), [])

  useEffect(() => () => {
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current)
  }, [])

  return { error, showError, clearError }
}
