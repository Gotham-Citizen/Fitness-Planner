// React
import { useEffect, useRef } from "react"
import { flushSync } from "react-dom"

import type { RefObject } from "react"

import type { DragGesture,WheelBurst } from "./swipeTabsModel"
import {
  COMMIT_RATIO,
  EDGE_DAMPING,
  isSoftStep,
  WHEEL_COMMIT_MAX_PX,
  WHEEL_END_MS,
  WHEEL_HORIZONTAL_BIAS,
  WHEEL_LINE_PX,
  WHEEL_LOCK_MS,
  WHEEL_START_PX,
} from "./swipeTabsModel"

// Utils
import { springTo } from "../../../utils/spring"
import { SETTLE_DAMPING, startsInHorizontalScroller, wheelStartTravel } from "../../../utils/swipeMotion"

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
  // Sideways/vertical travel of a burst that has not been claimed yet.
  const pendingRef = useRef({ dx: 0, dy: 0, at: 0 })
  // The wheel listener is attached once per enabled flip, so it reads the live
  // tab data through a ref instead of re-subscribing on every render.
  const wheelContextRef = useRef({ activeIndex, tabs, onNavigate })

  useEffect(() => {
    wheelContextRef.current = { activeIndex, tabs, onNavigate }
  })

  useEffect(() => {
    const root = rootRef.current
    if (!root || !wheelActive) return undefined

    const finishWheel = () => {
      window.clearTimeout(wheelTimerRef.current)
      wheelTimerRef.current = 0
      // The next burst starts from zero, so a quick second swipe does not
      // inherit this one's travel and commit early.
      pendingRef.current = { dx: 0, dy: 0, at: 0 }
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
      const gesture = wheelRef.current
      const { activeIndex: index, tabs: order, onNavigate: navigate } = wheelContextRef.current

      // Momentum from a turn that already committed: one more page would be a
      // jump, so swallow the rest of the burst — unless it has become a
      // vertical scroll, which the page still needs.
      if (gesture?.committed) {
        if (Math.abs(dy) > Math.abs(dx) * WHEEL_HORIZONTAL_BIAS) {
          wheelRef.current = null
          window.clearTimeout(wheelTimerRef.current)
          wheelTimerRef.current = 0
          return
        }
        event.preventDefault()
        scheduleEnd(WHEEL_LOCK_MS)
        return
      }

      if (!gesture) {
        // A press inside a horizontal rail keeps its own sideways pan.
        if (startsInHorizontalScroller(event.target as Node | null)) return
        // Only a clearly sideways burst starts a page drag, but the travel is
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
        // accumulated start instead of restarting the drag from zero.
        wheelRef.current = { shown: start - dx, acc: start - dx, committed: false }
      }

      const current = wheelRef.current
      if (!current) return
      event.preventDefault()
      current.acc += dx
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
      if (!blocked && Math.abs(current.acc) >= commitAt) {
        current.committed = true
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
