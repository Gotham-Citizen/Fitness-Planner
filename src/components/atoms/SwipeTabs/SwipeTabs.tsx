// React
import { type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useCallback, useEffect, useRef } from "react";
import { flushSync } from "react-dom"

import { BACK_EDGE_PX, CANCEL_PX, COMMIT_RATIO, COMMIT_VELOCITY, type DragGesture, EDGE_DAMPING, isSoftStep, POINTER_HORIZONTAL_BIAS, START_PX } from "./swipeTabsModel";
import { useSwipeTabsWheel } from "./useSwipeTabsWheel"

// Utils
import { clearSwipeSurface, paintSwipeSurface, SETTLE_DAMPING, springTo, startsInHorizontalScroller, swipeProgress } from "../../../utils/index"

// Styles
import "./SwipeTabs.css"

// Hooks
import { useMediaQuery } from "../../../hooks"

type SwipeTabsProps = {
  enabled?: boolean
  backEdge?: boolean
  tabs?: string[]
  activeIndex?: number
  /** Steps whose two stops share a bottom tab (Build: exercises, programs). */
  softPairs?: string[][]
  onNavigate?: (tab: string) => void
  children?: ReactNode
}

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
 * starts inside; on a drill-down the left edge stays with the back swipe.
 *
 * Touch is phones and tablets only (inert from 900px up). The trackpad's
 * two-finger horizontal swipe drives the same page turn at any width through
 * `wheel`, one step per burst.
 *
 * `softPairs` names steps between two stops that share a bottom tab (Build's
 * exercises and programs). Those two pages are one tab, so turning them like a
 * page swept the search bar and every movement card across the screen for what
 * is really a tab switch. A soft step paints nothing while the finger drags;
 * on release it only commits, and the page's own TabSlide plays the same
 * nudge-and-crossfade a click on its tab does.
 */
export const SwipeTabs = ({
  enabled = false,
  backEdge = false,
  tabs = [],
  activeIndex = -1,
  softPairs = [],
  onNavigate,
  children,
}: SwipeTabsProps) => {
  const isSmall = useMediaQuery("(max-width: 899.98px)")
  const active = enabled && isSmall && activeIndex >= 0 && tabs.length > 0
  // The trackpad path is not tied to the phone breakpoint: laptop windows are
  // usually wider than 900px, and that is exactly where two-finger swipes live.
  const wheelActive = enabled && activeIndex >= 0 && tabs.length > 0
  const rootRef = useRef<HTMLDivElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const gestureRef = useRef<DragGesture | null>(null)
  const stopSpringRef = useRef<(() => void) | null>(null)
  const suppressClickAtRef = useRef(0)
  // Which way the page is travelling; crossing rest flips the offset's sign
  // against this and becomes the closing squash of the caterpillar.
  const motionSignRef = useRef(0)
  // Measured once per gesture rather than per frame.
  const widthRef = useRef(1)
  const tabbarRef = useRef<HTMLElement | null>(null)

  const cancelSpring = useCallback(() => {
    stopSpringRef.current?.()
    stopSpringRef.current = null
  }, [])

  const measureWidth = useCallback(() => {
    widthRef.current = rootRef.current?.clientWidth || window.innerWidth || 1
    return widthRef.current
  }, [])

  // The bottom bar owns `--tabbar-swipe-p`. Writing it on the bar instead of on
  // the root element keeps each frame's style recalculation inside the bar,
  // rather than invalidating every property inherited from <html> on each
  // pointermove of a page turn.
  const paintTabbar = useCallback((progress: number) => {
    let bar = tabbarRef.current
    if (!bar?.isConnected) {
      bar = document.querySelector<HTMLElement>(".mobile-tabbar")
      tabbarRef.current = bar
    }
    if (bar) bar.style.setProperty("--tabbar-swipe-p", progress.toFixed(4))
    else document.documentElement.style.setProperty("--tabbar-swipe-p", progress.toFixed(4))
  }, [])

  const paint = useCallback((offset: number) => {
    const panel = panelRef.current!
    const width = widthRef.current
    paintSwipeSurface(panel, { offset, width, follow: 1, motionSign: motionSignRef.current })
    paintTabbar(swipeProgress(offset, width))
  }, [paintTabbar])

  const rest = useCallback(() => {
    clearSwipeSurface(panelRef.current)
    motionSignRef.current = 0
    paintTabbar(0)
  }, [paintTabbar])

  useEffect(() => () => {
    cancelSpring()
    rest()
  }, [cancelSpring, rest])

  useEffect(() => {
    const onResize = () => measureWidth()
    window.addEventListener("resize", onResize)
    window.addEventListener("orientationchange", onResize)
    measureWidth()
    return () => {
      window.removeEventListener("resize", onResize)
      window.removeEventListener("orientationchange", onResize)
    }
  }, [measureWidth])

  // Trackpad page turn (see useSwipeTabsWheel).
  useSwipeTabsWheel({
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
  })

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!active) return
    if (event.button != null && event.button > 0) return
    if (backEdge && event.clientX <= BACK_EDGE_PX) return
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

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current
    if (!gesture || event.pointerId !== gesture.id) return
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY

    if (!gesture.active) {
      if (Math.abs(dy) > CANCEL_PX && Math.abs(dy) > Math.abs(dx)) {
        gestureRef.current = null
        return
      }
      if (Math.abs(dx) < START_PX || Math.abs(dx) < Math.abs(dy) * POINTER_HORIZONTAL_BIAS) return
      gesture.active = true
      try {
        rootRef.current?.setPointerCapture?.(event.pointerId)
      } catch {
        // Capture is optional; the drag keeps tracking without it.
      }
    } else if (Math.abs(dy) > CANCEL_PX && Math.abs(dy) > Math.abs(dx) * POINTER_HORIZONTAL_BIAS) {
      // A press that started diagonally can turn into a vertical scroll once
      // it is under way; yield instead of dragging the page sideways.
      gestureRef.current = null
      rest()
      return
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
    // A soft step never paints: the page must not travel, because on release
    // the tab's own slide animation performs the switch.
    gesture.soft = !blocked && isSoftStep(softPairs, tabs[activeIndex], tabs[nextIndex])
    if (gesture.soft) return
    motionSignRef.current = Math.sign(gesture.dx)
    paint(gesture.dx)
  }

  const endGesture = (event?: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current
    if (!gesture) return
    if (event && event.pointerId !== gesture.id) return
    gestureRef.current = null
    if (!gesture.active) return

    suppressClickAtRef.current = performance.now()
    const width = measureWidth()
    const direction = gesture.dx < 0 ? 1 : -1
    const nextIndex = activeIndex + direction
    const fast = Math.abs(gesture.velocity) > COMMIT_VELOCITY
      && Math.sign(gesture.velocity) === Math.sign(gesture.dx || direction)
    const commit = nextIndex >= 0
      && nextIndex < tabs.length
      && (Math.abs(gesture.dx) > width * COMMIT_RATIO || fast)

    // Soft step: nothing was painted, so there is no offset to hand over. A
    // commit just lets the planner's TabSlide animate the switch.
    if (gesture.soft) {
      if (commit) flushSync(() => onNavigate?.(tabs[nextIndex]))
      rest()
      return
    }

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

  const handleClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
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
