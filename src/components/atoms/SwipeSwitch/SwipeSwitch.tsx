// React
import { type PointerEvent as ReactPointerEvent, type ReactNode, useCallback, useEffect, useRef } from "react";

import { CANCEL_PX, COMMIT_MAX_PX, COMMIT_RATIO, COMMIT_VELOCITY, type DragGesture, type LiveGroup, POINTER_HORIZONTAL_BIAS, START_PX } from "./swipeSwitchModel";
import { useSwipeSwitchWheel } from "./useSwipeSwitchWheel"

// Utils
import { startsInHorizontalScroller } from "../../../utils/index"

// Styles
import "./SwipeSwitch.css"

// Hooks
import { useMediaQuery } from "../../../hooks"

type SwipeSwitchProps = {
  enabled?: boolean
  index?: number
  count?: number
  claim?: "tabs" | "panel"
  onCommit?: (index: number) => void
  className?: string
  children?: ReactNode
}

/**
 * Swipe left/right to change the active item of a small tab group rendered
 * inside the wrapper — a `.seg` button group plus its slide panel.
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
}: SwipeSwitchProps) => {
  const isSmall = useMediaQuery("(max-width: 899.98px)")
  const active = enabled && isSmall && count > 1 && index >= 0
  // The trackpad path is not tied to the phone breakpoint.
  const wheelActive = enabled && count > 1 && index >= 0
  const rootRef = useRef<HTMLDivElement | null>(null)
  const gestureRef = useRef<DragGesture | null>(null)
  // Measured once per gesture rather than per event.
  const widthRef = useRef(1)
  // The wheel listener is attached once, so it reads the live group through a
  // ref instead of re-subscribing whenever the parent re-renders.
  const liveRef = useRef<LiveGroup>({ index, count, onCommit })

  useEffect(() => {
    liveRef.current = { index, count, onCommit }
  })

  const measureWidth = useCallback(() => {
    widthRef.current = rootRef.current?.clientWidth || window.innerWidth || 1
    return widthRef.current
  }, [])

  // Trackpad stepping (see useSwipeSwitchWheel).
  useSwipeSwitchWheel({ rootRef, gestureRef, wheelActive, claim, measureWidth, liveRef })

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!active) return
    if (event.button != null && event.button > 0) return
    const target = event.target as Element | null
    if (startsInHorizontalScroller(target)) return
    // Only a press that starts on the tab strip belongs to the group, unless
    // the caller asked for the whole panel (`claim="panel"`). The wrapper also
    // holds the panel, and claiming drags there used to swallow the page swipe
    // (Build's Programs list could not be swiped on to Workouts).
    if (claim !== "panel" && !target?.closest?.("[data-swipe-group]")) return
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

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current
    if (!gesture || event.pointerId !== gesture.id) return
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY

    if (!gesture.claimed) {
      if (Math.abs(dy) > CANCEL_PX && Math.abs(dy) > Math.abs(dx)) {
        gestureRef.current = null
        return
      }
      if (Math.abs(dx) < START_PX || Math.abs(dx) < Math.abs(dy) * POINTER_HORIZONTAL_BIAS) return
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
    } else if (Math.abs(dy) > CANCEL_PX && Math.abs(dy) > Math.abs(dx) * POINTER_HORIZONTAL_BIAS) {
      gestureRef.current = null
      return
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

  const endGesture = (event?: ReactPointerEvent<HTMLDivElement>) => {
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
    const flick =
      Math.abs(gesture.velocity) > COMMIT_VELOCITY &&
      Math.sign(gesture.velocity) === Math.sign(gesture.dx)
    const commit = inRange && (Math.abs(gesture.dx) > commitAt || flick)

    if (commit) onCommit?.(nextIndex)
  }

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
