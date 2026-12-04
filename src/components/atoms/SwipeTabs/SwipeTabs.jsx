// React
import { useCallback, useEffect, useRef } from "react"
import { flushSync } from "react-dom"

// Hooks
import { useMediaQuery } from "../../../hooks/useMediaQuery.js"

// Utils
import { springTo } from "../../../utils/spring.js"
import { clearSwipeSurface, paintSwipeSurface, SETTLE_DAMPING, startsInHorizontalScroller, swipeProgress } from "../../../utils/swipeMotion.js"

// Styles
import "./SwipeTabs.css"

// Horizontal travel before a press becomes a tab drag.
const START_PX = 10
// Vertical travel that means the user was scrolling, not swiping.
const CANCEL_PX = 24
// Distance (fraction of the width) that commits the page change.
const COMMIT_RATIO = 0.22
// A flick faster than this (px/ms) commits even over a short distance.
const COMMIT_VELOCITY = 0.45
// Rubber-band factor at the first/last tab.
const EDGE_DAMPING = 0.32

/**
 * Swipe left/right between the top-level tabs. The page follows the finger
 * and stretches like a caterpillar along the drag; on release the shared
 * spring (stiffness 240, damping 18) finishes the movement, with the next page
 * taking over at the finger's offset so the gesture reads as one continuous
 * page turn — and the overshoot on landing is the small rebound.
 *
 * The same offset drives `--tabbar-swipe-p`, which the bottom tab bar turns
 * into the labels' colour and weight gradient while the page is in flight.
 * Vertical scrolling is untouched, and so is any horizontal rail the press
 * starts inside.
 *
 * Phones and tablets only: the gesture is inert from 900px up.
 */
export const SwipeTabs = ({ enabled = false, tabs = [], activeIndex = -1, onNavigate, children }) => {
  const isSmall = useMediaQuery("(max-width: 899.98px)")
  const active = enabled && isSmall && activeIndex >= 0 && tabs.length > 0
  const rootRef = useRef(null)
  const panelRef = useRef(null)
  const gestureRef = useRef(null)
  const stopSpringRef = useRef(null)
  const suppressClickAtRef = useRef(0)
  // Which way the page is travelling; crossing rest flips the offset's sign
  // against this and becomes the closing squash of the caterpillar.
  const motionSignRef = useRef(0)

  const cancelSpring = useCallback(() => {
    stopSpringRef.current?.()
    stopSpringRef.current = null
  }, [])

  const paint = useCallback((offset) => {
    const panel = panelRef.current
    const width = rootRef.current?.clientWidth || window.innerWidth || 1
    if (!panel) return
    paintSwipeSurface(panel, { offset, width, follow: 1, motionSign: motionSignRef.current })
    document.documentElement.style.setProperty("--tabbar-swipe-p", swipeProgress(offset, width).toFixed(4))
  }, [])

  const rest = useCallback(() => {
    clearSwipeSurface(panelRef.current)
    motionSignRef.current = 0
    document.documentElement.style.setProperty("--tabbar-swipe-p", "0")
  }, [])

  useEffect(() => () => {
    cancelSpring()
    rest()
  }, [cancelSpring, rest])

  const viewportWidth = () => rootRef.current?.clientWidth || window.innerWidth || 1

  const handlePointerDown = (event) => {
    if (!active) return
    if (event.button != null && event.button > 0) return
    if (startsInHorizontalScroller(event.target)) return
    cancelSpring()
    gestureRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastAt: performance.now(),
      velocity: 0,
      dx: 0,
      active: false,
    }
  }

  const handlePointerMove = (event) => {
    const gesture = gestureRef.current
    if (!gesture || event.pointerId !== gesture.id) return
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY

    if (!gesture.active) {
      if (Math.abs(dy) > CANCEL_PX && Math.abs(dy) > Math.abs(dx)) {
        gestureRef.current = null
        return
      }
      if (Math.abs(dx) < START_PX || Math.abs(dx) < Math.abs(dy)) return
      gesture.active = true
      try {
        rootRef.current?.setPointerCapture?.(event.pointerId)
      } catch {
        // Capture is optional; the drag keeps tracking without it.
      }
    }

    const now = performance.now()
    const elapsed = now - gesture.lastAt
    if (elapsed > 0) gesture.velocity = (event.clientX - gesture.lastX) / elapsed
    gesture.lastX = event.clientX
    gesture.lastAt = now

    const direction = dx < 0 ? 1 : -1
    const nextIndex = activeIndex + direction
    const blocked = nextIndex < 0 || nextIndex >= tabs.length
    gesture.dx = blocked ? dx * EDGE_DAMPING : dx
    motionSignRef.current = Math.sign(gesture.dx)
    paint(gesture.dx)
  }

  const endGesture = (event) => {
    const gesture = gestureRef.current
    if (!gesture) return
    if (event && event.pointerId !== gesture.id) return
    gestureRef.current = null
    if (!gesture.active) return

    suppressClickAtRef.current = performance.now()
    const width = viewportWidth()
    const direction = gesture.dx < 0 ? 1 : -1
    const nextIndex = activeIndex + direction
    const fast = Math.abs(gesture.velocity) > COMMIT_VELOCITY
      && Math.sign(gesture.velocity) === Math.sign(gesture.dx || direction)
    const commit = nextIndex >= 0
      && nextIndex < tabs.length
      && (Math.abs(gesture.dx) > width * COMMIT_RATIO || fast)

    if (!commit) {
      stopSpringRef.current = springTo({
        from: gesture.dx,
        to: 0,
        velocity: gesture.velocity * 1000,
        damping: SETTLE_DAMPING,
        onUpdate: paint,
        onRest: rest,
      })
      return
    }

    // Swap the page while the panel is still at the finger's offset, then let
    // the new page finish the remaining distance on the same spring.
    const offset = gesture.dx + direction * width
    flushSync(() => onNavigate?.(tabs[nextIndex]))
    motionSignRef.current = Math.sign(offset)
    paint(offset)
    stopSpringRef.current = springTo({
      from: offset,
      to: 0,
      velocity: gesture.velocity * 1000,
      damping: SETTLE_DAMPING,
      onUpdate: paint,
      onRest: rest,
    })
  }

  const handleClickCapture = (event) => {
    if (performance.now() - suppressClickAtRef.current > 400) return
    // Swallow the click that trails a completed swipe.
    suppressClickAtRef.current = 0
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <div
      ref={rootRef}
      className="swipe-tabs"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      onClickCapture={handleClickCapture}
    >
      <div ref={panelRef} className="swipe-tabs-panel swipe-surface">
        {children}
      </div>
    </div>
  )
}
