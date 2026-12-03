// React
import { useCallback, useEffect, useRef } from "react"
import { flushSync } from "react-dom"

// Utils
import { springTo } from "../../../utils/spring.js"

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
 * Swipe left/right between the top-level tabs. The page follows the finger;
 * on release the motion is finished by the shared spring (stiffness 240,
 * damping 22), with the next page taking over at the finger's offset so the
 * gesture reads as one continuous movement. Vertical scrolling is untouched.
 */
export const SwipeTabs = ({ enabled = false, tabs = [], activeIndex = -1, onNavigate, children }) => {
  const rootRef = useRef(null)
  const panelRef = useRef(null)
  const gestureRef = useRef(null)
  const stopSpringRef = useRef(null)
  const suppressClickAtRef = useRef(0)

  const cancelSpring = useCallback(() => {
    stopSpringRef.current?.()
    stopSpringRef.current = null
  }, [])

  const setOffset = useCallback((x) => {
    const panel = panelRef.current
    if (!panel) return
    panel.style.transform = x ? `translate3d(${x}px, 0, 0)` : ""
  }, [])

  useEffect(() => () => cancelSpring(), [cancelSpring])

  const viewportWidth = () => rootRef.current?.clientWidth || window.innerWidth || 1

  const handlePointerDown = (event) => {
    if (!enabled || activeIndex < 0 || tabs.length === 0) return
    if (event.button != null && event.button > 0) return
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
    setOffset(gesture.dx)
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
        onUpdate: setOffset,
        onRest: () => setOffset(0),
      })
      return
    }

    // Swap the page while the panel is still at the finger's offset, then let
    // the new page finish the remaining distance on the same spring.
    const offset = gesture.dx + direction * width
    flushSync(() => onNavigate?.(tabs[nextIndex]))
    setOffset(offset)
    stopSpringRef.current = springTo({
      from: offset,
      to: 0,
      velocity: gesture.velocity * 1000,
      onUpdate: setOffset,
      onRest: () => setOffset(0),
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
      <div ref={panelRef} className="swipe-tabs-panel">
        {children}
      </div>
    </div>
  )
}
