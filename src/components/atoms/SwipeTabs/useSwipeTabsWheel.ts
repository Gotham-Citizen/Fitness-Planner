// React
import { type RefObject, useEffect, useRef } from "react";
import { flushSync } from "react-dom"

import { COMMIT_RATIO, type DragGesture, EDGE_DAMPING, isSoftStep, WHEEL_COMMIT_MAX_PX, WHEEL_COMMIT_VELOCITY, WHEEL_END_MS, WHEEL_HORIZONTAL_BIAS, WHEEL_LINE_PX, WHEEL_LOCK_MS, WHEEL_START_PX, type WheelBurst } from "./swipeTabsModel";

// Utils
import { clearWheelPageCommit, emptyWheelAccumulator, notifyWheelPageCommitted, onWheelClaimed, SETTLE_DAMPING, springTo, startsInHorizontalScroller, WHEEL_REVERSE_PX, type WheelAccumulator, wheelIsHorizontal, wheelIsVertical, wheelSample, wheelStartsNewSwipe, wheelVelocity } from "../../../utils/index"

/** Everything the wheel gesture reads from the SwipeTabs surface. */
export type UseSwipeTabsWheelArgs = {
  rootRef: RefObject<HTMLDivElement | null>
  gestureRef: RefObject<DragGesture | null>
  widthRef: RefObject<number>
  wheelActive: boolean
  activeIndex: number
  tabs: string[]
  softPairs: string[][]
  onNavigate?: (tab: string) => void
  motionSignRef: RefObject<number>
  stopSpringRef: RefObject<(() => void) | null>
  cancelSpring: () => void
  measureWidth: () => number
  paint: (offset: number) => void
  rest: () => void
}

/**
 * Trackpad page turn. The listener is native and non-passive on purpose:
 * React attaches `onWheel` passively, and only a non-passive listener can keep
 * the browser from turning the same two-finger swipe into a back or forward
 * navigation. Vertical wheel events are never claimed, so scrolling is
 * untouched.
 */
export const useSwipeTabsWheel = ({
  rootRef,
  gestureRef,
  widthRef,
  wheelActive,
  activeIndex,
  tabs,
  softPairs,
  onNavigate,
  motionSignRef,
  stopSpringRef,
  cancelSpring,
  measureWidth,
  paint,
  rest,
}: UseSwipeTabsWheelArgs) => {
  const wheelRef = useRef<WheelBurst | null>(null)
  const wheelTimerRef = useRef(0)
  // Direction lock for the whole burst, before and after it is claimed.
  const wheelAccRef = useRef<WheelAccumulator>(emptyWheelAccumulator())
  // The wheel listener is attached once per enabled flip, so it reads the live
  // tab data through a ref instead of re-subscribing on every render.
  const wheelContextRef = useRef({ activeIndex, tabs, onNavigate })

  useEffect(() => {
    wheelContextRef.current = { activeIndex, tabs, onNavigate }
  })

  // An inner tab group claimed this wheel stream: drop any partial travel this
  // pager saw before the claim, so it cannot turn a page on that gesture.
  useEffect(() => onWheelClaimed(() => {
    window.clearTimeout(wheelTimerRef.current)
    wheelTimerRef.current = 0
    wheelAccRef.current = emptyWheelAccumulator()
    wheelRef.current = null
    clearWheelPageCommit()
  }), [])

  // Release the shared lock only when the pager really goes away, not on a
  // prop-driven listener refresh in the middle of a slide's momentum tail.
  useEffect(() => () => clearWheelPageCommit(), [])

  useEffect(() => {
    const root = rootRef.current
    if (!root || !wheelActive) return undefined

    const finishWheel = () => {
      window.clearTimeout(wheelTimerRef.current)
      wheelTimerRef.current = 0
      // The next burst starts from zero, so a quick second swipe does not
      // inherit this one's travel and commit early.
      wheelAccRef.current = emptyWheelAccumulator()
      const gesture = wheelRef.current
      wheelRef.current = null
      // A committed burst is already springing home; nothing left to settle.
      if (!gesture || gesture.committed) return
      if (Math.abs(gesture.shown) < 0.5) {
        rest()
        return
      }
      stopSpringRef.current = springTo({
        from: gesture.shown,
        to: 0,
        velocity: 0,
        damping: SETTLE_DAMPING,
        onUpdate: paint,
        onRest: rest,
      })
    }

    const scheduleEnd = (delay: number) => {
      window.clearTimeout(wheelTimerRef.current)
      wheelTimerRef.current = window.setTimeout(finishWheel, delay)
    }

    const handleWheel = (event: WheelEvent) => {
      // Trackpad pinch arrives as ctrl+wheel; a touch or mouse drag owns the page.
      if (event.ctrlKey || gestureRef.current) return

      const unit = event.deltaMode === 1 ? WHEEL_LINE_PX : event.deltaMode === 2 ? widthRef.current : 1
      const dx = event.deltaX * unit
      const dy = event.deltaY * unit
      const now = performance.now()
      let acc = wheelSample(wheelAccRef.current, { dx, dy, now })
      let gesture = wheelRef.current
      const { activeIndex: index, tabs: order, onNavigate: navigate } = wheelContextRef.current

      // Direction lock with hysteresis: once vertical travel outweighs the
      // sideways travel, the burst belongs to the page's own scrolling again —
      // including a burst that already claimed or committed a page turn. Do
      // not preventDefault this event, so the browser still scrolls it.
      if (wheelIsVertical(acc, WHEEL_HORIZONTAL_BIAS)) {
        if (gesture?.committed) {
          // Keep the commit lock alive for this slide's horizontal tail, but
          // release the direction lock so a fresh swipe starts from zero.
          gesture.commit!.lastEventAt = now
          gesture.commit!.rampSteps = 0
          wheelAccRef.current = emptyWheelAccumulator()
          scheduleEnd(WHEEL_LOCK_MS)
          return
        }
        finishWheel()
        return
      }

      // Momentum from a turn that already committed: swallow decaying inertia
      // so one swipe cannot turn two pages, but re-arm as soon as the event
      // looks like a fresh deliberate swipe (ramp-up, reversal or lock expiry).
      if (gesture?.committed) {
        if (gesture.commit && wheelStartsNewSwipe(gesture.commit, { dx, now })) {
          finishWheel()
          acc = wheelSample(wheelAccRef.current, { dx, dy, now })
          gesture = null
        } else {
          // Keep the direction lock from accumulating this slide's horizontal
          // inertia, so a vertical scroll right after the turn is released.
          wheelAccRef.current = emptyWheelAccumulator()
          event.preventDefault()
          scheduleEnd(WHEEL_LOCK_MS)
          return
        }
      }

      if (!gesture) {
        // A press inside a horizontal rail keeps its own sideways pan — unless
        // the rail is already at its edge in this direction, in which case the
        // gesture passes through to the page pager.
        if (startsInHorizontalScroller(event.target as Node | null, acc.dx)) return
        // Only a clearly sideways burst starts a page drag, but the travel is
        // accumulated first: a trackpad ramps in with a run of 1–3px events,
        // and a per-event threshold dropped the start of the gesture.
        if (!wheelIsHorizontal(acc, WHEEL_START_PX, WHEEL_HORIZONTAL_BIAS)) return
        cancelSpring()
        measureWidth()
        // Seed with the travel already seen, so this event's dx lands on the
        // accumulated start instead of restarting the drag from zero.
        wheelRef.current = { shown: 0, acc: acc.dx - dx, committed: false }
      }

      const current = wheelRef.current!
      event.preventDefault()
      const reversed = current.acc !== 0
        && Math.sign(dx) !== Math.sign(current.acc)
        && Math.abs(dx) >= WHEEL_REVERSE_PX
      current.acc += dx
      if (reversed) {
        // A swipe the other way (e.g. right after hitting an edge) starts from
        // this event instead of first cancelling the old burst's travel.
        wheelAccRef.current = emptyWheelAccumulator()
        acc = wheelSample(wheelAccRef.current, { dx, dy, now })
        current.acc = dx
        rest()
      } else {
        // Cap an edge rubber-band so a reversal is always close at hand.
        const edgeCap = Math.min(widthRef.current * COMMIT_RATIO, WHEEL_COMMIT_MAX_PX) * 1.5
        current.acc = Math.max(-edgeCap, Math.min(edgeCap, current.acc))
      }
      const direction = current.acc < 0 ? 1 : -1
      const nextIndex = index + direction
      const blocked = nextIndex < 0 || nextIndex >= order.length
      const soft = !blocked && isSoftStep(softPairs, order[index], order[nextIndex])
      current.shown = blocked ? current.acc * EDGE_DAMPING : current.acc
      if (soft) {
        // Nothing travels; the tab's own slide does the switch on commit.
        rest()
      } else {
        motionSignRef.current = Math.sign(current.shown)
        paint(current.shown)
      }

      const commitAt = Math.min(widthRef.current * COMMIT_RATIO, WHEEL_COMMIT_MAX_PX)
      const flick = Math.abs(acc.dx) >= WHEEL_START_PX * 2
        && wheelVelocity(acc, now) >= WHEEL_COMMIT_VELOCITY
      if (!blocked && (Math.abs(current.acc) >= commitAt || flick)) {
        current.committed = true
        current.commit = {
          at: now,
          lastEventAt: now,
          direction: Math.sign(dx) || -direction,
          reverseDx: 0,
          peakAbsDx: Math.abs(dx),
          lastAbsDx: Math.abs(dx),
          decaying: false,
          rampSteps: 0,
        }
        // Inner tab groups that only mount on the destination page need the
        // same lock, or this swipe's tail would step their first tab too.
        notifyWheelPageCommitted(current.commit)
        // Start a fresh direction lock for the momentum tail, so a vertical
        // scroll right after the turn is released instead of swallowed.
        wheelAccRef.current = emptyWheelAccumulator()
        if (soft) {
          flushSync(() => navigate?.(order[nextIndex]))
          rest()
          scheduleEnd(WHEEL_LOCK_MS)
          return
        }
        // Same hand-over as the pointer path: swap the page at the current
        // offset, then let the new page finish the distance on the spring.
        const offset = current.shown + direction * widthRef.current
        flushSync(() => navigate?.(order[nextIndex]))
        motionSignRef.current = Math.sign(offset)
        paint(offset)
        stopSpringRef.current = springTo({
          from: offset,
          to: 0,
          velocity: 0,
          damping: SETTLE_DAMPING,
          onUpdate: paint,
          onRest: rest,
        })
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
  }, [wheelActive, gestureRef, cancelSpring, measureWidth, paint, rest, softPairs, rootRef, widthRef, motionSignRef, stopSpringRef])
}
