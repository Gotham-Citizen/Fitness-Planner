// React
import { useEffect, useRef, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Styles
import "./BackToTop.css"

// Show the button only after the scroller has travelled two full screens.
const SCREEN_FACTOR = 2
const SCROLL_DURATION_MS = 500

// Accelerate, then decelerate.
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2)

const prefersReducedMotion = () =>
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)

/**
 * Floating "back to top" button for the page scroll container (".app-main" —
 * the window itself never scrolls because ".app" is 100svh with overflow
 * hidden; every template renders its own ".app-main", so this atom mounts
 * and unmounts together with its scroller). Hidden until two screens tall;
 * click animates back to the top over 500ms unless the user prefers reduced
 * motion.
 */
export const BackToTop = () => {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  const scrollerRef = useRef<HTMLElement | null>(null)
  const scrollRafRef = useRef(0)
  const cancelScrollRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    const scroller = document.querySelector<HTMLElement>(".app-main")
    if (!scroller) return undefined
    scrollerRef.current = scroller

    const updateVisibility = () => {
      setVisible(scroller.scrollTop > scroller.clientHeight * SCREEN_FACTOR)
    }

    // Sync on attach: a restored scroll offset (see useViewScrollRestore /
    // useScrollMemory) already counts, even before the first scroll event.
    updateVisibility()
    scroller.addEventListener("scroll", updateVisibility, { passive: true })
    window.addEventListener("resize", updateVisibility)
    return () => {
      scrollerRef.current = null
      if (scrollRafRef.current) cancelAnimationFrame(scrollRafRef.current)
      scrollRafRef.current = 0
      cancelScrollRef.current?.()
      scroller.removeEventListener("scroll", updateVisibility)
      window.removeEventListener("resize", updateVisibility)
    }
  }, [])

  const handleBackToTop = () => {
    const scroller = scrollerRef.current
    if (!scroller) return
    cancelScrollRef.current?.()

    if (prefersReducedMotion()) {
      scroller.scrollTop = 0
      return
    }

    const from = scroller.scrollTop
    if (from <= 0) return

    const startedAt = performance.now()
    let cancelled = false

    const cleanup = () => {
      scroller.removeEventListener("wheel", cancel)
      scroller.removeEventListener("touchstart", cancel)
      scroller.removeEventListener("pointerdown", cancel)
      window.removeEventListener("keydown", cancel)
      if (cancelScrollRef.current === cancel) cancelScrollRef.current = null
    }

    const cancel = () => {
      if (cancelled) return
      cancelled = true
      if (scrollRafRef.current) cancelAnimationFrame(scrollRafRef.current)
      scrollRafRef.current = 0
      cleanup()
    }

    const step = (now: number) => {
      if (cancelled) return
      const progress = Math.min(1, (now - startedAt) / SCROLL_DURATION_MS)
      scroller.scrollTop = from * (1 - easeInOutCubic(progress))
      if (progress >= 1) {
        cancel()
        return
      }
      scrollRafRef.current = requestAnimationFrame(step)
    }

    cancelScrollRef.current = cancel
    // A real user gesture takes back control of the scroller.
    scroller.addEventListener("wheel", cancel, { passive: true })
    scroller.addEventListener("touchstart", cancel, { passive: true })
    scroller.addEventListener("pointerdown", cancel, { passive: true })
    window.addEventListener("keydown", cancel)
    scrollRafRef.current = requestAnimationFrame(step)
  }

  if (!visible) return null

  return (
    <button
      type="button"
      className="back-to-top"
      onClick={handleBackToTop}
      aria-label={t("common.backToTop")}
      title={t("common.backToTop")}
    >
      <span aria-hidden="true">↑</span>
    </button>
  )
}
