// React
import { useEffect, useRef } from "react"

import type { RefObject } from "react"

import type { DragGesture, LiveGroup, WheelBurst } from "./swipeSwitchModel"
import {
  WHEEL_COMMIT_PX,
  WHEEL_END_MS,
  WHEEL_HORIZONTAL_BIAS,
  WHEEL_LINE_PX,
  WHEEL_LOCK_MS,
  WHEEL_START_PX,
} from "./swipeSwitchModel"

// Utils
import { startsInHorizontalScroller, wheelStartTravel } from "../../../utils/swipeMotion"

/** Everything the trackpad stepping reads from the tab group. */
export type UseSwipeSwitchWheelArgs = {
  rootRef: RefObject<HTMLDivElement | null>
  gestureRef: RefObject<DragGesture | null>
  wheelActive: boolean
  /** `"tabs"` claims the tab strip only; `"panel"` claims the whole surface. */
  claim: "tabs" | "panel"
  measureWidth: () => void
  liveRef: RefObject<LiveGroup>
}

/**
 * Trackpad stepping for a small tab group. Native and non-passive on purpose:
 * React attaches `onWheel` passively, and only a non-passive listener can both
 * keep the browser's history gesture out of it and stop the page pager above
 * from acting on the same swipe. Vertical wheel events are never claimed, so
 * the page still scrolls.
 */
export const useSwipeSwitchWheel = ({
  rootRef,
  gestureRef,
  wheelActive,
  claim,
  measureWidth,
  liveRef,
}: UseSwipeSwitchWheelArgs) => {
  // Wheel burst: null when idle, else { acc, committed }.
  const wheelRef = useRef<WheelBurst | null>(null)
  const wheelTimerRef = useRef<number>(0)
  // Sideways/vertical travel of a burst that has not been claimed yet.
  const pendingRef = useRef({ dx: 0, dy: 0, at: 0 })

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

    const scheduleEnd = (delay: number) => {
      window.clearTimeout(wheelTimerRef.current)
      wheelTimerRef.current = window.setTimeout(finishWheel, delay)
    }

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || gestureRef.current) return

      const unit = event.deltaMode === 1 ? WHEEL_LINE_PX : 1
      const dx = event.deltaX * unit
      const dy = event.deltaY * unit
      const burst = wheelRef.current
      const live = liveRef.current
      const target = event.target as Element | null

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
        if (claim !== "panel" && !target?.closest?.("[data-swipe-group]")) return
        // A burst started in a horizontal rail keeps its own pan.
        if (startsInHorizontalScroller(target)) return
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
      if (!current) return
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
  }, [wheelActive, claim, measureWidth, rootRef, gestureRef, liveRef])
}
