import { useCallback, useEffect, useRef, useState } from "react"

/** Exit animation length; matches `dialog-card-out` / `dialog-mask-out`. */
const CLOSE_MS = 180

const prefersReducedMotion = () => (
  typeof window !== "undefined"
  && typeof window.matchMedia === "function"
  && window.matchMedia("(prefers-reduced-motion: reduce)").matches
)

/**
 * Shared dialog motion. The entry animation lives on the base classes
 * (mask fades to 0.45 opacity, card springs 0.8 → 1). Closing adds
 * `is-closing` so the mask/card fade out and the card shrinks slightly,
 * then runs the caller's action — usually unmounting the dialog.
 *
 * `closeWith` is idempotent and reverts if the dialog stays mounted, so
 * a close the owner refuses (e.g. one blocked while a save is in flight)
 * never leaves an invisible dialog behind.
 */
export const useDialogMotion = () => {
  const [closing, setClosing] = useState(false)
  const closingRef = useRef(false)
  const timeoutRef = useRef<number | null>(null)
  const revertRafRef = useRef<number | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (timeoutRef.current != null) clearTimeout(timeoutRef.current)
      if (revertRafRef.current != null) cancelAnimationFrame(revertRafRef.current)
    }
  }, [])

  const closeWith = useCallback((after?: () => void) => {
    if (closingRef.current) return
    if (prefersReducedMotion()) {
      after?.()
      return
    }

    closingRef.current = true
    setClosing(true)
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null
      after?.()
      revertRafRef.current = requestAnimationFrame(() => {
        revertRafRef.current = null
        if (!mountedRef.current) return
        closingRef.current = false
        setClosing(false)
      })
    }, CLOSE_MS)
  }, [])

  return { closing, closeWith }
}
