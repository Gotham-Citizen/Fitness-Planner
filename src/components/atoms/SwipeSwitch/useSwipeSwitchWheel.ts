// React
import { type RefObject, useEffect, useRef } from "react";

import { type DragGesture, type LiveGroup, WHEEL_COMMIT_PX, WHEEL_COMMIT_VELOCITY, WHEEL_END_MS, WHEEL_HORIZONTAL_BIAS, WHEEL_LINE_PX, WHEEL_LOCK_MS, WHEEL_START_PX, type WheelBurst } from "./swipeSwitchModel";

import { emptyWheelAccumulator, notifyWheelClaimed, startsInHorizontalScroller, type WheelAccumulator, wheelInPageCommitMomentum, wheelIsHorizontal, wheelIsVertical, wheelSample, wheelStartsNewSwipe, wheelVelocity } from "../../../utils/index"
// Utils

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
  // Direction lock for the whole burst, before and after it is claimed.
  const wheelAccRef = useRef<WheelAccumulator>(emptyWheelAccumulator())

  useEffect(() => {
    const root = rootRef.current
    if (!root || !wheelActive) return undefined

    const finishWheel = () => {
      window.clearTimeout(wheelTimerRef.current)
      wheelTimerRef.current = 0
      // The next burst starts from zero, so a quick second swipe does not
      // inherit this one's travel and commit early.
      wheelAccRef.current = emptyWheelAccumulator()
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
      const now = performance.now()
      let acc = wheelSample(wheelAccRef.current, { dx, dy, now })
      let burst = wheelRef.current
      const live = liveRef.current
      const target = event.target as Element | null
      const vertical = wheelIsVertical(acc, WHEEL_HORIZONTAL_BIAS)

      // Momentum of a page turn just committed by the outer pager — including
      // the tail arriving after this group mounted on the new page — belongs to
      // that swipe, not to this group's first tab.
      if (wheelInPageCommitMomentum({ dx, now }, vertical)) {
        wheelAccRef.current = emptyWheelAccumulator()
        if (!vertical) {
          event.preventDefault()
          event.stopPropagation()
        }
        scheduleEnd(WHEEL_LOCK_MS)
        return
      }

      // Direction lock with hysteresis: once vertical travel outweighs the
      // sideways travel, hand the burst back to the page's own scrolling.
      if (vertical) {
        if (burst?.committed) {
          // Let the page scroll this event (no preventDefault), but keep the
          // horizontal tail of the committed step away from the page pager
          // and keep its momentum lock alive.
          burst.commit!.lastEventAt = now
          burst.commit!.rampSteps = 0
          event.stopPropagation()
          wheelAccRef.current = emptyWheelAccumulator()
          scheduleEnd(WHEEL_LOCK_MS)
          return
        }
        finishWheel()
        return
      }

      // Momentum from a step that already committed: swallow decaying inertia
      // so one swipe cannot step twice, but re-arm for a fresh deliberate swipe.
      if (burst?.committed) {
        if (burst.commit && wheelStartsNewSwipe(burst.commit, { dx, now })) {
          finishWheel()
          acc = wheelSample(wheelAccRef.current, { dx, dy, now })
          burst = null
        } else {
          // Keep the direction lock from accumulating this slide's horizontal
          // inertia, so a vertical scroll right after the turn is released.
          wheelAccRef.current = emptyWheelAccumulator()
          event.preventDefault()
          event.stopPropagation()
          scheduleEnd(WHEEL_LOCK_MS)
          return
        }
      }

      if (!burst) {
        // Same region rule as the finger: unless the caller claimed the whole
        // panel, only a burst over the tab strip belongs to the group.
        if (claim !== "panel" && !target?.closest?.("[data-swipe-group]")) return
        // A burst started in a horizontal rail keeps its own pan — unless the
        // rail is already at its edge in this direction.
        if (startsInHorizontalScroller(target, acc.dx)) return
        // Only a clearly sideways burst starts a step, but the travel is
        // accumulated first: a trackpad ramps in with a run of 1–3px events,
        // and a per-event threshold dropped the start of the gesture.
        if (!wheelIsHorizontal(acc, WHEEL_START_PX, WHEEL_HORIZONTAL_BIAS)) return
        // Same edge rule as the finger: a burst with no item that way keeps
        // its own pan, so the page pager's wheel handler above takes it.
        const towardNext = acc.dx < 0
        const nextIndex = live.index + (towardNext ? 1 : -1)
        if (nextIndex < 0 || nextIndex >= live.count) {
          wheelAccRef.current = emptyWheelAccumulator()
          return
        }
        measureWidth()
        // Seed with the travel already seen, so this event's dx lands on the
        // accumulated start instead of restarting the step from zero.
        wheelRef.current = { acc: acc.dx - dx, committed: false }
        // The outer page pager saw this burst's ramp-in before the claim; drop
        // it so the same gesture cannot also turn a page.
        notifyWheelClaimed()
      }

      const current = wheelRef.current!
      event.preventDefault()
      event.stopPropagation()
      current.acc += dx

      const towardNext = current.acc < 0
      const nextIndex = live.index + (towardNext ? 1 : -1)
      const flick = Math.abs(acc.dx) >= WHEEL_START_PX * 2
        && wheelVelocity(acc, now) >= WHEEL_COMMIT_VELOCITY
      if (nextIndex >= 0 && nextIndex < live.count
        && (Math.abs(current.acc) >= WHEEL_COMMIT_PX || flick)) {
        current.committed = true
        current.commit = {
          at: now,
          lastEventAt: now,
          direction: Math.sign(dx) || (towardNext ? -1 : 1),
          reverseDx: 0,
          peakAbsDx: Math.abs(dx),
          lastAbsDx: Math.abs(dx),
          decaying: false,
          rampSteps: 0,
        }
        // Reset the direction lock so vertical scrolling right after the step
        // is not swallowed by the momentum lock.
        wheelAccRef.current = emptyWheelAccumulator()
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
