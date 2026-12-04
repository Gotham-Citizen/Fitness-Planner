// React
import { useCallback, useEffect, useRef } from "react"

// Hooks
import { useMediaQuery } from "../../../hooks/useMediaQuery.js"

// Utils
import { springTo } from "../../../utils/spring.js"
import { clearSwipeSurface, paintSwipeSurface, SETTLE_DAMPING, startsInHorizontalScroller, swipeProgress } from "../../../utils/swipeMotion.js"

// Styles
import "./SwipeSwitch.css"

// Horizontal travel before a press becomes a page drag.
const START_PX = 12
// Vertical travel that means the user was scrolling, not swiping.
const CANCEL_PX = 24
// Fraction of the width that commits the change…
const COMMIT_RATIO = 0.18
// …or a flick faster than this (px/ms).
const COMMIT_VELOCITY = 0.4
// The surface only tugs a third of the way; committing animates the change.
const FOLLOW = 0.34

/**
 * Swipe left/right to change the active item of a small tab group rendered
 * inside the wrapper — a `.seg` tablist plus its slide panel.
 *
 * The page does not travel with the finger here: the group tugs toward the
 * gesture, stretches like a caterpillar, and the shared spring settles it.
 * `onCommit(index)` performs the switch, so the caller keeps charge of the
 * content animation (TabSlide, the `.seg` pill, …).
 *
 * The wrapper carries `data-swipe-labels`, so the labels inside interpolate
 * colour and weight with `--swipe-p` (see src/index.css).
 *
 * Phones and tablets only: the gesture is inert from 900px up.
 */
export const SwipeSwitch = ({
  enabled = true,
  index = 0,
  count = 0,
  onCommit,
  className = "",
  children,
}) => {
  const isSmall = useMediaQuery("(max-width: 899.98px)")
  const active = enabled && isSmall && count > 1 && index >= 0
  const rootRef = useRef(null)
  const gestureRef = useRef(null)
  const stopSpringRef = useRef(null)
  // Travel direction of the surface, so the spring's overshoot reads as squash.
  const motionSignRef = useRef(0)

  const cancelSpring = useCallback(() => {
    stopSpringRef.current?.()
    stopSpringRef.current = null
  }, [])

  useEffect(() => () => cancelSpring(), [cancelSpring])

  const width = () => rootRef.current?.clientWidth || window.innerWidth || 1

  const surface = () => rootRef.current?.querySelector(".swipe-surface")

  const paint = (offset) => {
    const w = width()
    paintSwipeSurface(surface(), { offset, width: w, follow: FOLLOW, motionSign: motionSignRef.current })
    rootRef.current?.style.setProperty("--swipe-p", swipeProgress(offset, w).toFixed(4))
  }

  const rest = () => {
    clearSwipeSurface(surface())
    motionSignRef.current = 0
    rootRef.current?.style.setProperty("--swipe-p", "0")
  }

  const handlePointerDown = (event) => {
    if (!active) return
    if (event.button != null && event.button > 0) return
    if (startsInHorizontalScroller(event.target)) return
    // Only a press that starts on the tab strip belongs to the group. The
    // wrapper also holds the panel, and claiming drags there swallowed the
    // page swipe (Build's Programs list could not be swiped on to Workouts).
    if (!event.target?.closest?.('[role="tablist"]')) return
    // A drag on the strip is the group's alone: the page-level SwipeTabs
    // wrapper sits above the whole app, and without this the same drag would
    // turn the page as well as the group (Build's tabs jumped to Workouts).
    event.stopPropagation()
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
    gesture.dx = dx
    motionSignRef.current = Math.sign(dx)
    paint(dx)
  }

  const endGesture = (event) => {
    const gesture = gestureRef.current
    if (!gesture) return
    if (event && event.pointerId !== gesture.id) return
    gestureRef.current = null
    if (!gesture.active) return

    const w = width()
    const towardNext = gesture.dx < 0
    const nextIndex = index + (towardNext ? 1 : -1)
    const inRange = nextIndex >= 0 && nextIndex < count
    const flick = Math.abs(gesture.velocity) > COMMIT_VELOCITY
      && Math.sign(gesture.velocity) === Math.sign(gesture.dx)
    const commit = inRange && (Math.abs(gesture.dx) > w * COMMIT_RATIO || flick)
    const progress = swipeProgress(gesture.dx, w)

    if (commit) onCommit?.(nextIndex)

    // After a commit the labels move one slot over, so the same visual
    // progress is `progress - sign` against the new active item. Both cases
    // then spring back to rest — that return is where the rebound comes from.
    //
    // The panel keeps the position the finger left it in (the content swap must
    // not jump it sideways) and springs home in pixels: the shared spring's
    // rest thresholds are tuned for px, so it settles fully and its overshoot
    // reads as the closing squash instead of cutting off at half a page.
    const fromP = commit ? progress - (towardNext ? 1 : -1) : progress
    const fromPx = gesture.dx
    motionSignRef.current = Math.sign(fromPx)
    rootRef.current?.style.setProperty("--swipe-p", fromP.toFixed(4))
    paintSwipeSurface(surface(), { offset: fromPx, width: w, follow: FOLLOW, motionSign: motionSignRef.current })

    stopSpringRef.current = springTo({
      from: fromPx,
      to: 0,
      velocity: gesture.velocity * 1000,
      damping: SETTLE_DAMPING,
      onUpdate: (value) => {
        // The labels unwind from their new slot in step with the panel.
        const remaining = fromPx === 0 ? 0 : value / fromPx
        rootRef.current?.style.setProperty("--swipe-p", (fromP * remaining).toFixed(4))
        paintSwipeSurface(surface(), { offset: value, width: w, follow: FOLLOW, motionSign: motionSignRef.current })
      },
      onRest: rest,
    })
  }

  return (
    <div
      ref={rootRef}
      className={`swipe-switch ${className}`.trim()}
      data-swipe-labels=""
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
    >
      {children}
    </div>
  )
}
