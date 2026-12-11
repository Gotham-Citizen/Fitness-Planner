// React
import { useCallback, useEffect, useRef } from "react"

/* Magnetic pull for a single button: while the pointer is within reach of the
   button's border, the button leans toward it. The lean is 0.3x the distance
   from the button centre, capped at 16px, and the inner label adds another
   0.6x on top of the button's own shift (1.6x in total, a two-layer parallax).
   CSS owns the easing: 220ms ease-out while following, ~600ms spring back. */

const PULL = 0.3
const MAX_SHIFT = 16

/** Reach outside the button border, by viewport width. */
const reachForWidth = (width: number) => {
  if (width >= 1440) return 80
  if (width >= 1280) return 72
  if (width >= 900) return 60
  if (width >= 640) return 48
  return 40
}

const clampShift = (n: number) => Math.min(MAX_SHIFT, Math.max(-MAX_SHIFT, n))

/**
 * Returns a ref callback for the button that follows the pointer. Works with a
 * plain <button> or with the Button atom's `ref` prop, and re-attaches when the
 * element appears later (the home start button only renders once a plan is
 * scheduled). Motion is skipped when the user prefers reduced motion.
 */
export const useMagneticPointer = <T extends HTMLElement>() => {
  const cleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => () => {
    cleanupRef.current?.()
    cleanupRef.current = null
  }, [])

  return useCallback((el: T | null) => {
    cleanupRef.current?.()
    cleanupRef.current = null
    if (!el || typeof window === "undefined") return
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return

    let shiftX = 0
    let shiftY = 0

    const settle = () => {
      shiftX = 0
      shiftY = 0
      el.style.setProperty("--mag-x", "0px")
      el.style.setProperty("--mag-y", "0px")
      el.classList.remove("is-pulled")
    }

    // Applied straight from the pointer event: pointermove already arrives at
    // display rate, and this keeps the pull working even where animation
    // frames are throttled (background iframes, some embedded previews).
    const follow = (event: PointerEvent) => {
      if (el.matches(":disabled")) {
        settle()
        return
      }
      const rect = el.getBoundingClientRect()
      // getBoundingClientRect already includes the shift we applied, so take it
      // back out and measure against the button's resting box.
      const left = rect.left - shiftX
      const top = rect.top - shiftY
      const right = left + rect.width
      const bottom = top + rect.height
      // Distance from the pointer to the nearest point on the button border.
      const outX = Math.max(left - event.clientX, 0, event.clientX - right)
      const outY = Math.max(top - event.clientY, 0, event.clientY - bottom)
      const inReach = Math.hypot(outX, outY) <= reachForWidth(window.innerWidth)

      shiftX = inReach ? clampShift((event.clientX - (left + right) / 2) * PULL) : 0
      shiftY = inReach ? clampShift((event.clientY - (top + bottom) / 2) * PULL) : 0
      el.style.setProperty("--mag-x", `${shiftX.toFixed(2)}px`)
      el.style.setProperty("--mag-y", `${shiftY.toFixed(2)}px`)
      el.classList.toggle("is-pulled", inReach)
    }

    // A touch or pen has no hover state: once it lifts or the browser takes the
    // gesture over, let go instead of leaving the button parked. A mouse keeps
    // its pull until it moves out of reach.
    const onPointerEnd = (event: PointerEvent) => {
      if (event.pointerType === "touch" || event.pointerType === "pen") settle()
    }

    const onScroll = (event: Event) => {
      if (event.target instanceof Node && el.contains(event.target)) return
      settle()
    }

    window.addEventListener("pointermove", follow, { passive: true })
    window.addEventListener("pointerup", onPointerEnd)
    window.addEventListener("pointercancel", onPointerEnd)
    window.addEventListener("scroll", onScroll, true)
    window.addEventListener("blur", settle)

    cleanupRef.current = () => {
      window.removeEventListener("pointermove", follow)
      window.removeEventListener("pointerup", onPointerEnd)
      window.removeEventListener("pointercancel", onPointerEnd)
      window.removeEventListener("scroll", onScroll, true)
      window.removeEventListener("blur", settle)
      el.classList.remove("is-pulled")
      el.style.removeProperty("--mag-x")
      el.style.removeProperty("--mag-y")
    }
  }, [])
}
