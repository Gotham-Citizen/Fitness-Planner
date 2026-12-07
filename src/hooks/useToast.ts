// React
import { useCallback, useEffect, useRef, useState } from "react"

// Motion spec: rise 28px + fade in over 260ms, hold 1200ms, then fade out.
const ENTER_MS = 260
const HOLD_MS = 1200
const EXIT_MS = 200

/**
 * One short, self-dismissing notification at a time. Used for shop and throw
 * feedback, which is transient information rather than an error: it never
 * blocks the page and does not need a dismiss button.
 */
export const useToast = () => {
  const [toast, setToast] = useState<{ id: number; message: string; leaving: boolean } | null>(null)
  const timersRef = useRef<number[]>([])

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer))
    timersRef.current = []
  }, [])

  const showToast = useCallback((message: string) => {
    if (!message) return
    clearTimers()
    setToast({ id: performance.now(), message, leaving: false })
    timersRef.current.push(window.setTimeout(() => {
      setToast((current) => (current ? { ...current, leaving: true } : current))
    }, ENTER_MS + HOLD_MS))
    timersRef.current.push(window.setTimeout(() => setToast(null), ENTER_MS + HOLD_MS + EXIT_MS))
  }, [clearTimers])

  useEffect(() => clearTimers, [clearTimers])

  return { toast, showToast }
}
