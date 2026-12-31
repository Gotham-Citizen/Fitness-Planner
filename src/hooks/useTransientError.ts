// React
import { useCallback, useEffect, useRef, useState } from "react"

/**
 * App-level error toast state. The timer is owned here so every showError
 * caller shares one dismiss cycle and the timeout is cleared on unmount.
 */
export const useTransientError = () => {
  // State
  const [error, setError] = useState<string | null>(null)
  const errorTimerRef = useRef<number | null>(null)

  // Actions
  const showError = useCallback((msg?: unknown) => {
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current)
    const text = typeof msg === "string" ? msg : msg ? String(msg) : null
    if (text) {
      setError(text)
      errorTimerRef.current = window.setTimeout(() => setError(null), 5000)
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
