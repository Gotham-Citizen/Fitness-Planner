// React
import { useEffect, useRef } from "react"

// Dragging past either edge moves the content at half speed, up to 120px.
const DAMPING = 0.5
const MAX_STRETCH = 120
// Release: critically-ish damped spring (mass 1, stiffness 50, damping 22).
const SPRING_STIFFNESS = 50
const SPRING_DAMPING = 22
const SPRING_MASS = 1
const SETTLE_DISTANCE = 0.5
const SETTLE_VELOCITY = 0.5
const MAX_FRAME_MS = 32
const MOVEMENT_SLOP = 6
// A finger that has been still for longer than this releases with no throw.
const VELOCITY_IDLE_MS = 80

/**
 * Touch overscroll bounce for the ".app-main" scroller. Attach the returned
 * ref to the wrapper that should move; the hook finds the scroller above it.
 *
 * Only touch/pen drags are intercepted, and only when the scroller is already
 * at the top (dragging down) or bottom (dragging up). Wheel scrolling on
 * desktop is untouched.
 */
export const useOverscrollBounce = () => {
  const contentRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const content = contentRef.current
    if (!content) return undefined
    const scroller = content.closest(".app-main")
    if (!scroller) return undefined
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined

    let startY = 0
    let startX = 0
    // Offset when the current drag began, so grabbing a settling card does not
    // make it jump back to the finger's raw half-distance.
    let startOffset = 0
    let pulling = false
    let edge: "top" | "bottom" | null = null
    let offset = 0
    let velocity = 0
    let rafId = 0
    let lastFrameTs = 0
    let lastMoveTs = 0

    const setOffset = (value: number) => {
      offset = value
      content.style.transform = value === 0 ? "" : `translate3d(0, ${value}px, 0)`
    }

    const stopSpring = () => {
      if (rafId) cancelAnimationFrame(rafId)
      rafId = 0
      lastFrameTs = 0
    }

    const springStep = (ts: number) => {
      const elapsed = lastFrameTs ? Math.min(MAX_FRAME_MS, ts - lastFrameTs) : 16
      lastFrameTs = ts
      const dt = elapsed / 1000
      const acceleration = (-SPRING_STIFFNESS * offset - SPRING_DAMPING * velocity) / SPRING_MASS
      velocity += acceleration * dt
      const next = Math.max(-MAX_STRETCH, Math.min(MAX_STRETCH, offset + velocity * dt))
      setOffset(next)
      if (Math.abs(next) < SETTLE_DISTANCE && Math.abs(velocity) < SETTLE_VELOCITY) {
        setOffset(0)
        velocity = 0
        rafId = 0
        lastFrameTs = 0
        return
      }
      rafId = requestAnimationFrame(springStep)
    }

    const startSpring = () => {
      stopSpring()
      if (offset === 0) return
      rafId = requestAnimationFrame(springStep)
    }

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return
      stopSpring()
      const touch = event.touches[0]
      startY = touch.clientY
      startX = touch.clientX
      startOffset = offset
      pulling = false
      edge = null
      velocity = 0
      lastMoveTs = 0
    }

    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1) return
      const touch = event.touches[0]
      const dy = touch.clientY - startY
      const dx = touch.clientX - startX

      if (!pulling) {
        if (Math.abs(dy) < MOVEMENT_SLOP || Math.abs(dy) <= Math.abs(dx)) return
        if (dy > 0 && scroller.scrollTop <= 0) {
          edge = "top"
        } else if (dy < 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1) {
          edge = "bottom"
        } else {
          return
        }
        pulling = true
      } else if ((edge === "top" && dy <= 0) || (edge === "bottom" && dy >= 0)) {
        // The user reversed past the edge: hand the rest of the gesture back
        // to the browser's normal scrolling instead of holding it hostage.
        pulling = false
        edge = null
        velocity = 0
        lastMoveTs = 0
        // Let any existing stretch settle instead of snapping to zero.
        startSpring()
        return
      }

      // Own the gesture while stretching so the browser does not also scroll
      // or apply its own rubber band.
      if (event.cancelable) event.preventDefault()

      const damped = startOffset + dy * DAMPING
      const next = edge === "top"
        ? Math.min(MAX_STRETCH, Math.max(0, damped))
        : Math.max(-MAX_STRETCH, Math.min(0, damped))

      const now = performance.now()
      if (lastMoveTs) {
        const moveDt = Math.max(1, now - lastMoveTs)
        velocity = ((next - offset) / moveDt) * 1000
      }
      lastMoveTs = now
      setOffset(next)
    }

    const onTouchEnd = () => {
      pulling = false
      // Released after holding still: do not fling from a stale velocity.
      if (!lastMoveTs || performance.now() - lastMoveTs > VELOCITY_IDLE_MS) velocity = 0
      lastMoveTs = 0
      // Settles the current stretch; a no-op when the content is at rest.
      startSpring()
    }

    const onTouchCancel = () => {
      pulling = false
      velocity = 0
      lastMoveTs = 0
      startSpring()
    }

    // The bundled DOM lib has no touch entries in ElementEventMap, so these
    // listeners go on as plain Event listeners and are narrowed by the handlers.
    const listen = (
      type: string,
      handler: (event: TouchEvent) => void,
      options?: AddEventListenerOptions,
    ) => scroller.addEventListener(type, handler as EventListener, options)
    const unlisten = (type: string, handler: (event: TouchEvent) => void) =>
      scroller.removeEventListener(type, handler as EventListener)

    listen("touchstart", onTouchStart, { passive: true })
    listen("touchmove", onTouchMove, { passive: false })
    listen("touchend", onTouchEnd)
    listen("touchcancel", onTouchCancel)

    return () => {
      stopSpring()
      content.style.transform = ""
      unlisten("touchstart", onTouchStart)
      unlisten("touchmove", onTouchMove)
      unlisten("touchend", onTouchEnd)
      unlisten("touchcancel", onTouchCancel)
    }
  }, [])

  return contentRef
}
