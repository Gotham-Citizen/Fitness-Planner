// React
import { useCallback, useEffect, useRef } from "react"
import { flushSync } from "react-dom"

// Hooks
import { useMediaQuery } from "../../../hooks/useMediaQuery.js"

// Utils
import { springTo } from "../../../utils/spring.js"
import { clearSwipeSurface, paintSwipeSurface, SETTLE_DAMPING, startsInHorizontalScroller, swipeProgress, wheelStartTravel } from "../../../utils/swipeMotion.js"

// Styles
import "./SwipeTabs.css"

// Horizontal travel before a press becomes a tab drag. Kept short: the page
// has to answer the first few pixels of a real swipe, or the start of the
// gesture reads as lag.
const START_PX = 8
// Vertical travel that means the user was scrolling, not swiping.
const CANCEL_PX = 24
// Distance (fraction of the width) that commits the page change. Kept low so
// a deliberate but short thumb swipe still turns the page instead of snapping
// back — that snap-back is what reads as "the swipe didn't work".
const COMMIT_RATIO = 0.16
// A flick faster than this (px/ms) commits even over a short distance.
const COMMIT_VELOCITY = 0.32
// Rubber-band factor at the first/last tab.
const EDGE_DAMPING = 0.32
// Presses this close to the left edge belong to PagePush's back swipe (keep in
// sync with its SWIPE_EDGE_PX), not to the page turn.
const BACK_EDGE_PX = 24

// --- Trackpad: two-finger horizontal swipe (`wheel` events with deltaX) ---
// A burst of wheel events is one gesture. It is claimed as a page drag after
// this much horizontal travel…
const WHEEL_START_PX = 6
// …and counts as released once no event has arrived for this long. Short, so a
// burst that did not commit springs back as soon as the fingers lift instead
// of hanging at its tug for a beat.
const WHEEL_END_MS = 100
// After the turn commits, the burst's momentum keeps arriving. Swallow it for
// this long (renewed by every event) so one swipe can never turn two pages.
const WHEEL_LOCK_MS = 240
// Commit distance cap for wide windows: 16% of 1440px would be a 230px swipe.
const WHEEL_COMMIT_MAX_PX = 96
// A wheel event has to be this much more sideways than vertical to claim the
// gesture; a slightly diagonal scroll keeps scrolling.
const WHEEL_HORIZONTAL_BIAS = 1.5
// `deltaMode` 1 (lines), from a classic wheel, converted to pixels.
const WHEEL_LINE_PX = 16

/** True when a step runs between two stops that live in the same bottom tab. */
const isSoftStep = (pairs, from, to) => (
  Boolean(from) && Boolean(to) && from !== to
  && pairs.some((pair) => pair.includes(from) && pair.includes(to))
)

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
export const SwipeTabs = ({ enabled = false, backEdge = false, tabs = [], activeIndex = -1, softPairs = [], onNavigate, children }) => {
  const isSmall = useMediaQuery("(max-width: 899.98px)")
  const active = enabled && isSmall && activeIndex >= 0 && tabs.length > 0
  // The trackpad path is not tied to the phone breakpoint: laptop windows are
  // usually wider than 900px, and that is exactly where two-finger swipes live.
  const wheelActive = enabled && activeIndex >= 0 && tabs.length > 0
  const rootRef = useRef(null)
  const panelRef = useRef(null)
  const gestureRef = useRef(null)
  const stopSpringRef = useRef(null)
  const suppressClickAtRef = useRef(0)
  // Which way the page is travelling; crossing rest flips the offset's sign
  // against this and becomes the closing squash of the caterpillar.
  const motionSignRef = useRef(0)
  // Wheel burst: null when idle, else { shown, acc, committed }.
  const wheelRef = useRef(null)
  const wheelTimerRef = useRef(0)
  // Sideways/vertical travel of a burst that has not been claimed yet.
  const pendingRef = useRef({ dx: 0, dy: 0, at: 0 })
  // Measured once per gesture rather than per frame.
  const widthRef = useRef(1)
  const tabbarRef = useRef(null)
  // The wheel listener is attached once per enabled flip, so it reads the live
  // tab data through a ref instead of re-subscribing on every render.
  const wheelContextRef = useRef({ activeIndex, tabs, onNavigate })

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
  const paintTabbar = useCallback((progress) => {
    let bar = tabbarRef.current
    if (!bar?.isConnected) {
      bar = document.querySelector(".mobile-tabbar")
      tabbarRef.current = bar
    }
    if (bar) bar.style.setProperty("--tabbar-swipe-p", progress.toFixed(4))
    else document.documentElement.style.setProperty("--tabbar-swipe-p", progress.toFixed(4))
  }, [])

  const paint = useCallback((offset) => {
    const panel = panelRef.current
    const width = widthRef.current || 1
    if (!panel) return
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

  useEffect(() => {
    wheelContextRef.current = { activeIndex, tabs, onNavigate }
  })

  // Trackpad page turn. The listener is native and non-passive on purpose:
  // React attaches `onWheel` passively, and only a non-passive listener can
  // keep the browser from turning the same two-finger swipe into a back or
  // forward navigation. Vertical wheel events are never claimed, so scrolling
  // the page is untouched.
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

    const scheduleEnd = (delay) => {
      window.clearTimeout(wheelTimerRef.current)
      wheelTimerRef.current = window.setTimeout(finishWheel, delay)
    }

    const handleWheel = (event) => {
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
        if (startsInHorizontalScroller(event.target)) return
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
  }, [wheelActive, cancelSpring, measureWidth, paint, rest, softPairs])

  const handlePointerDown = (event) => {
    if (!active) return
    if (event.button != null && event.button > 0) return
    if (backEdge && event.clientX <= BACK_EDGE_PX) return
    if (startsInHorizontalScroller(event.target)) return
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
      // Stop a settle only once the press is really a page drag. Cancelling on
      // pointerdown stranded the panel at its last painted offset whenever the
      // press turned into something else — a tap, or an in-page group's own
      // swipe, which now lets the press through instead of swallowing it.
      cancelSpring()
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
    // A soft step never paints: the page must not travel, because on release
    // the tab's own slide animation performs the switch.
    gesture.soft = !blocked && isSoftStep(softPairs, tabs[activeIndex], tabs[nextIndex])
    if (gesture.soft) return
    motionSignRef.current = Math.sign(gesture.dx)
    paint(gesture.dx)
  }

  const endGesture = (event) => {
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
      <div ref={panelRef} className="swipe-tabs-panel swipe-surface">
        {children}
      </div>
    </div>
  )
}
