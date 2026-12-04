// React
import { useCallback, useEffect, useRef } from "react"

// Hooks
import { useMediaQuery } from "../../../hooks/useMediaQuery.js"

// Utils
import { springTo } from "../../../utils/spring.js"
import { clearSwipeSurface, paintSwipeSurface, SETTLE_DAMPING, startsInHorizontalScroller, swipeProgress, wheelStartTravel } from "../../../utils/swipeMotion.js"

// Styles
import "./SwipeSwitch.css"

// Horizontal travel before a press becomes a drag. Short, so the group answers
// the first few pixels of the gesture instead of feeling late.
const START_PX = 8
// Vertical travel that means the user was scrolling, not swiping.
const CANCEL_PX = 24
// Fraction of the width that commits the change…
const COMMIT_RATIO = 0.18
// …or a flick faster than this (px/ms) commits even over a short distance.
const COMMIT_VELOCITY = 0.4
// The surface only tugs this far toward the finger — well short of the page
// turn's 1:1 follow. An in-page switch has to feel local, not like a page turn.
const FOLLOW = 0.2

// --- Trackpad: two-finger horizontal swipe (`wheel` events with deltaX) ---
// A burst of wheel events is one gesture; it is claimed after this much
// sideways travel…
const WHEEL_START_PX = 6
// …and counts as released once no event has arrived for this long. Short, so a
// burst that did not commit springs back as soon as the fingers lift.
const WHEEL_END_MS = 100
// After the step commits the burst's momentum keeps arriving; swallow it for
// this long (renewed by every event) so one swipe never steps two items.
const WHEEL_LOCK_MS = 240
// An in-page group is a short step, so it commits over a short distance.
const WHEEL_COMMIT_PX = 56
// A burst has to be this much more sideways than vertical to claim the gesture.
const WHEEL_HORIZONTAL_BIAS = 1.5
// `deltaMode` 1 (lines), from a classic wheel, converted to pixels.
const WHEEL_LINE_PX = 16

/**
 * Swipe left/right to change the active item of a small tab group rendered
 * inside the wrapper — a `.seg` tablist plus its slide panel.
 *
 * The page does not travel with the finger here: the group tugs a little way
 * toward the gesture, and the shared spring settles it. `onCommit(index)`
 * performs the switch, so the caller keeps charge of the content animation.
 *
 * `claim` decides which presses belong to the group: `"tabs"` (default) only
 * the tab strip, `"panel"` also the content — the balance view switches
 * Volume ↔ Strength from a swipe anywhere over the map or the list.
 *
 * Both the touch drag (phones/tablets) and a trackpad's two-finger horizontal
 * swipe (any width) drive it, and both stop the event from reaching the page
 * pager above, so one gesture never turns a page as well as a tab.
 *
 * The wrapper carries `data-swipe-labels`, so the labels inside interpolate
 * colour and weight with `--swipe-p` (see src/index.css).
 */
export const SwipeSwitch = ({
  enabled = true,
  index = 0,
  count = 0,
  claim = "tabs",
  onCommit,
  className = "",
  children,
}) => {
  const isSmall = useMediaQuery("(max-width: 899.98px)")
  const active = enabled && isSmall && count > 1 && index >= 0
  // The trackpad path is not tied to the phone breakpoint.
  const wheelActive = enabled && count > 1 && index >= 0
  const rootRef = useRef(null)
  const gestureRef = useRef(null)
  const stopSpringRef = useRef(null)
  // Travel direction of the surface, so the spring's overshoot reads as squash.
  const motionSignRef = useRef(0)
  // Wheel burst: null when idle, else { shown, acc, committed }.
  const wheelRef = useRef(null)
  const wheelTimerRef = useRef(0)
  // Sideways/vertical travel of a burst that has not been claimed yet.
  const pendingRef = useRef({ dx: 0, dy: 0, at: 0 })
  // Measured once per gesture rather than per frame.
  const widthRef = useRef(1)
  // The panel element is stable; walking the DOM for it on every frame is work
  // done in the middle of the gesture for nothing.
  const surfaceRef = useRef(null)
  // The wheel listener is attached once, so it reads the live group through a
  // ref instead of re-subscribing whenever the parent re-renders.
  const liveRef = useRef({ index, count, onCommit })

  const cancelSpring = useCallback(() => {
    stopSpringRef.current?.()
    stopSpringRef.current = null
  }, [])

  useEffect(() => () => cancelSpring(), [cancelSpring])

  useEffect(() => {
    liveRef.current = { index, count, onCommit }
  })

  const measureWidth = useCallback(() => {
    widthRef.current = rootRef.current?.clientWidth || window.innerWidth || 1
    return widthRef.current
  }, [])

  const surface = useCallback(() => {
    let el = surfaceRef.current
    if (!el?.isConnected) {
      el = rootRef.current?.querySelector(".swipe-surface") || null
      surfaceRef.current = el
    }
    return el
  }, [])

  const paint = useCallback((offset) => {
    const w = widthRef.current || 1
    paintSwipeSurface(surface(), {
      offset,
      width: w,
      follow: FOLLOW,
      motionSign: motionSignRef.current,
    })
    rootRef.current?.style.setProperty("--swipe-p", swipeProgress(offset, w).toFixed(4))
  }, [surface])

  const rest = useCallback(() => {
    clearSwipeSurface(surface())
    motionSignRef.current = 0
    rootRef.current?.style.setProperty("--swipe-p", "0")
  }, [surface])

  // Shared tail for both gestures: after a commit the labels move one slot
  // over, so the same visual progress is `progress - sign` against the new
  // active item; either way the surface then springs back to rest, and that
  // return is where the small rebound comes from. The panel keeps the position
  // the finger left it in (the content swap must not jump it sideways) and
  // springs home in pixels, because the shared spring's rest thresholds are
  // tuned for px.
  const settle = useCallback((dx, committed, towardNext, velocity = 0) => {
    const w = measureWidth()
    const progress = swipeProgress(dx, w)
    const fromP = committed ? progress - (towardNext ? 1 : -1) : progress
    const fromPx = dx
    motionSignRef.current = Math.sign(fromPx)
    rootRef.current?.style.setProperty("--swipe-p", fromP.toFixed(4))
    paintSwipeSurface(surface(), {
      offset: fromPx,
      width: w,
      follow: FOLLOW,
      motionSign: motionSignRef.current,
    })

    stopSpringRef.current = springTo({
      from: fromPx,
      to: 0,
      velocity,
      damping: SETTLE_DAMPING,
      onUpdate: (value) => {
        // The labels unwind from their new slot in step with the panel.
        const remaining = fromPx === 0 ? 0 : value / fromPx
        rootRef.current?.style.setProperty("--swipe-p", (fromP * remaining).toFixed(4))
        paintSwipeSurface(surface(), {
          offset: value,
          width: w,
          follow: FOLLOW,
          motionSign: motionSignRef.current,
        })
      },
      onRest: rest,
    })
  }, [measureWidth, rest, surface])

  const handlePointerDown = (event) => {
    if (!active) return
    if (event.button != null && event.button > 0) return
    if (startsInHorizontalScroller(event.target)) return
    // Only a press that starts on the tab strip belongs to the group, unless
    // the caller asked for the whole panel (`claim="panel"`). The wrapper also
    // holds the panel, and claiming drags there used to swallow the page swipe
    // (Build's Programs list could not be swiped on to Workouts).
    if (claim !== "panel" && !event.target?.closest?.('[role="tablist"]')) return
    // A drag in the group is the group's alone: the page-level SwipeTabs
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

    const w = measureWidth()
    const towardNext = gesture.dx < 0
    const nextIndex = index + (towardNext ? 1 : -1)
    const inRange = nextIndex >= 0 && nextIndex < count
    const flick = Math.abs(gesture.velocity) > COMMIT_VELOCITY
      && Math.sign(gesture.velocity) === Math.sign(gesture.dx)
    const commit = inRange && (Math.abs(gesture.dx) > w * COMMIT_RATIO || flick)

    if (commit) onCommit?.(nextIndex)
    settle(gesture.dx, commit, towardNext, gesture.velocity * 1000)
  }

  // Trackpad. Native and non-passive on purpose: React attaches `onWheel`
  // passively, and only a non-passive listener can both keep the browser's
  // history gesture out of it and stop the page pager above from acting on the
  // same swipe. Vertical wheel events are never claimed, so the page still
  // scrolls.
  useEffect(() => {
    const root = rootRef.current
    if (!root || !wheelActive) return undefined

    const finishWheel = () => {
      window.clearTimeout(wheelTimerRef.current)
      wheelTimerRef.current = 0
      // The next burst starts from zero, so a quick second swipe does not
      // inherit this one's travel and commit early.
      pendingRef.current = { dx: 0, dy: 0, at: 0 }
      const burst = wheelRef.current
      wheelRef.current = null
      // A committed burst is already springing home; nothing left to settle.
      if (!burst || burst.committed) return
      if (Math.abs(burst.shown) < 0.5) {
        rest()
        return
      }
      settle(burst.shown, false, burst.shown < 0)
    }

    const scheduleEnd = (delay) => {
      window.clearTimeout(wheelTimerRef.current)
      wheelTimerRef.current = window.setTimeout(finishWheel, delay)
    }

    const handleWheel = (event) => {
      if (event.ctrlKey || gestureRef.current) return

      const unit = event.deltaMode === 1 ? WHEEL_LINE_PX : 1
      const dx = event.deltaX * unit
      const dy = event.deltaY * unit
      const burst = wheelRef.current
      const live = liveRef.current

      // Momentum from a step that already committed: one more step would be a
      // jump, so swallow the rest of the burst — unless it has become a
      // vertical scroll, which the page still needs.
      if (burst?.committed) {
        if (Math.abs(dy) > Math.abs(dx) * WHEEL_HORIZONTAL_BIAS) {
          wheelRef.current = null
          window.clearTimeout(wheelTimerRef.current)
          wheelTimerRef.current = 0
          return
        }
        event.preventDefault()
        event.stopPropagation()
        scheduleEnd(WHEEL_LOCK_MS)
        return
      }

      if (!burst) {
        // Same region rule as the finger: unless the caller claimed the whole
        // panel, only a burst over the tab strip belongs to the group.
        if (claim !== "panel" && !event.target?.closest?.('[role="tablist"]')) return
        // A burst started in a horizontal rail keeps its own pan.
        if (startsInHorizontalScroller(event.target)) return
        // Only a clearly sideways burst starts a step, but the travel is
        // accumulated first: a trackpad ramps in with a run of 1–3px events,
        // and a per-event threshold dropped the start of the gesture.
        const start = wheelStartTravel(pendingRef.current, {
          dx,
          dy,
          now: performance.now(),
          startPx: WHEEL_START_PX,
          bias: WHEEL_HORIZONTAL_BIAS,
        })
        if (!start) return
        cancelSpring()
        measureWidth()
        // Seed with the travel already seen, so this event's dx lands on the
        // accumulated start instead of restarting the step from zero.
        wheelRef.current = { shown: start - dx, acc: start - dx, committed: false }
      }

      const current = wheelRef.current
      event.preventDefault()
      event.stopPropagation()
      current.acc += dx
      current.shown = current.acc
      motionSignRef.current = Math.sign(current.shown)
      paint(current.shown)

      const towardNext = current.acc < 0
      const nextIndex = live.index + (towardNext ? 1 : -1)
      if (nextIndex >= 0 && nextIndex < live.count && Math.abs(current.acc) >= WHEEL_COMMIT_PX) {
        current.committed = true
        live.onCommit?.(nextIndex)
        settle(current.shown, true, towardNext)
        scheduleEnd(WHEEL_LOCK_MS)
        return
      }

      scheduleEnd(WHEEL_END_MS)
    }

    root.addEventListener("wheel", handleWheel, { passive: false })
    return () => {
      root.removeEventListener("wheel", handleWheel)
      window.clearTimeout(wheelTimerRef.current)
      wheelTimerRef.current = 0
    }
  }, [wheelActive, claim, cancelSpring, measureWidth, paint, rest, settle])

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
