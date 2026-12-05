// React
import { useCallback, useEffect, useRef } from "react"

// Hooks
import { useMediaQuery } from "../../../hooks/useMediaQuery.js"

// Utils
import { startsInHorizontalScroller, wheelStartTravel } from "../../../utils/swipeMotion.js"

// Styles
import "./SwipeSwitch.css"

// Horizontal travel before a press becomes a drag. Short, so the group answers
// the first few pixels of the gesture instead of feeling late.
const START_PX = 8
// Vertical travel that means the user was scrolling, not swiping.
const CANCEL_PX = 24
// Fraction of the width that commits the change. A local step is a small
// switch, so it commits sooner than a full page turn (SwipeTabs needs 16% of
// the page)…
const COMMIT_RATIO = 0.14
// …and it is capped in px, so a wide phone does not need a long sweep for one
// tab.
const COMMIT_MAX_PX = 56
// …or a flick faster than this (px/ms) commits even over a short distance.
const COMMIT_VELOCITY = 0.3

// --- Trackpad: two-finger horizontal swipe (`wheel` events with deltaX) ---
// A burst of wheel events is one gesture; it is claimed after this much
// sideways travel…
const WHEEL_START_PX = 6
// …and counts as released once no event has arrived for this long. Short, so a
// burst that did not commit ends as soon as the fingers lift.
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
 * This is gesture detection only: the drag paints nothing. An in-page group is
 * a tab switch, so it has to end with exactly the animation a click on the tab
 * plays — the pill's own stretch-and-land in SegSelection and the panel's
 * TabSlide nudge. Dragging the surface along (even a short tug) added a second,
 * competing movement and warped the pill, which made a swipe feel like a small
 * page turn instead of a tab switch. On release the group only decides whether
 * the step commits and calls `onCommit(index)`, so the caller keeps charge of
 * the content animation.
 *
 * `claim` decides which presses belong to the group: `"tabs"` (default) only
 * the tab strip, `"panel"` also the content — the balance view walks its five
 * muscle-state modes from a swipe anywhere over the map or the list.
 *
 * Both the touch drag (phones/tablets) and a trackpad's two-finger horizontal
 * swipe (any width) drive it. A gesture the group can act on stops before the
 * page pager above, so one gesture never turns a page as well as a tab; one it
 * has no step for (right on the first item, left on the last) is left to the
 * pager and to PagePush instead of being swallowed.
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
  // Wheel burst: null when idle, else { acc, committed }.
  const wheelRef = useRef(null)
  const wheelTimerRef = useRef(0)
  // Sideways/vertical travel of a burst that has not been claimed yet.
  const pendingRef = useRef({ dx: 0, dy: 0, at: 0 })
  // Measured once per gesture rather than per event.
  const widthRef = useRef(1)
  // The wheel listener is attached once, so it reads the live group through a
  // ref instead of re-subscribing whenever the parent re-renders.
  const liveRef = useRef({ index, count, onCommit })

  useEffect(() => {
    liveRef.current = { index, count, onCommit }
  })

  const measureWidth = useCallback(() => {
    widthRef.current = rootRef.current?.clientWidth || window.innerWidth || 1
    return widthRef.current
  }, [])

  const handlePointerDown = (event) => {
    if (!active) return
    if (event.button != null && event.button > 0) return
    if (startsInHorizontalScroller(event.target)) return
    // Only a press that starts on the tab strip belongs to the group, unless
    // the caller asked for the whole panel (`claim="panel"`). The wrapper also
    // holds the panel, and claiming drags there used to swallow the page swipe
    // (Build's Programs list could not be swiped on to Workouts).
    if (claim !== "panel" && !event.target?.closest?.('[role="tablist"]')) return
    // The press is only recorded here, not claimed: the direction is still
    // unknown, and at the first/last item one direction has no step at all.
    // Claiming the press at pointerdown (stopPropagation) used to swallow that
    // drag whole — swiping right on Muscle status' first tab did nothing,
    // instead of handing the drag to the page pager above. The release is left
    // to bubble on purpose, so the pager drops the gesture it opened here.
    gestureRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastAt: performance.now(),
      velocity: 0,
      dx: 0,
      claimed: false,
    }
  }

  const handlePointerMove = (event) => {
    const gesture = gestureRef.current
    if (!gesture || event.pointerId !== gesture.id) return
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY

    if (!gesture.claimed) {
      if (Math.abs(dy) > CANCEL_PX && Math.abs(dy) > Math.abs(dx)) {
        gestureRef.current = null
        return
      }
      if (Math.abs(dx) < START_PX || Math.abs(dx) < Math.abs(dy)) return
      const nextIndex = index + (dx < 0 ? 1 : -1)
      // No step that way: let the rest of the gesture reach the page pager
      // (and PagePush's back edge) instead of consuming it for nothing.
      if (nextIndex < 0 || nextIndex >= count) {
        gestureRef.current = null
        return
      }
      gesture.claimed = true
      try {
        rootRef.current?.setPointerCapture?.(event.pointerId)
      } catch {
        // Capture is optional; the drag keeps tracking without it.
      }
    }

    // A drag the group took is the group's alone: the page-level SwipeTabs
    // wrapper sits above the whole app, and without this the same drag would
    // turn the page as well as the group (Build's tabs jumped to Workouts).
    // Nothing above is stopped, so a gesture the group cannot use still
    // reaches the pager.
    event.stopPropagation()

    const now = performance.now()
    const elapsed = now - gesture.lastAt
    if (elapsed > 0) gesture.velocity = (event.clientX - gesture.lastX) / elapsed
    gesture.lastX = event.clientX
    gesture.lastAt = now
    gesture.dx = dx
  }

  const endGesture = (event) => {
    const gesture = gestureRef.current
    if (!gesture) return
    if (event && event.pointerId !== gesture.id) return
    gestureRef.current = null
    // A declined gesture has no step to settle: its moves already reached the
    // page pager, which owns the release too.
    if (!gesture.claimed) return

    const w = measureWidth()
    const towardNext = gesture.dx < 0
    const nextIndex = index + (towardNext ? 1 : -1)
    const inRange = nextIndex >= 0 && nextIndex < count
    const commitAt = Math.min(w * COMMIT_RATIO, COMMIT_MAX_PX)
    const flick = Math.abs(gesture.velocity) > COMMIT_VELOCITY
      && Math.sign(gesture.velocity) === Math.sign(gesture.dx)
    const commit = inRange && (Math.abs(gesture.dx) > commitAt || flick)

    if (commit) onCommit?.(nextIndex)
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
      wheelRef.current = null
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
        // Same edge rule as the finger: a burst with no item that way keeps
        // its own pan, so the page pager's wheel handler above takes it.
        const towardNext = start < 0
        const nextIndex = live.index + (towardNext ? 1 : -1)
        if (nextIndex < 0 || nextIndex >= live.count) {
          pendingRef.current = { dx: 0, dy: 0, at: 0 }
          return
        }
        measureWidth()
        // Seed with the travel already seen, so this event's dx lands on the
        // accumulated start instead of restarting the step from zero.
        wheelRef.current = { acc: start - dx, committed: false }
      }

      const current = wheelRef.current
      event.preventDefault()
      event.stopPropagation()
      current.acc += dx

      const towardNext = current.acc < 0
      const nextIndex = live.index + (towardNext ? 1 : -1)
      if (nextIndex >= 0 && nextIndex < live.count && Math.abs(current.acc) >= WHEEL_COMMIT_PX) {
        current.committed = true
        live.onCommit?.(nextIndex)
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
  }, [wheelActive, claim, measureWidth])

  return (
    <div
      ref={rootRef}
      className={`swipe-switch ${className}`.trim()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
    >
      {children}
    </div>
  )
}
