// React
import { useCallback, useEffect, useRef, useState } from "react"

// Hooks
import { useMediaQuery } from "../../../hooks/index.js"

// Components
import { Button } from "../../atoms/index.js"

// Styles
import "./SwipeToDeleteRow.css"

// Phones and tablets only; from 1024px up the caller keeps its corner ✕ button.
const SWIPE_QUERY = "(max-width: 1023.98px)"
// The row follows the finger one-to-one, the way a native swipe action does.
const DAMPING = 1
// The revealed action strip is 30% of the row (see the CSS), so that is how far
// the content travels when the row latches open.
const REVEAL_RATIO = 0.3
// A pull released past 10% of the row's width latches open.
const OPEN_RATIO = 0.1
// Release short of the threshold, or a committed delete: spring over 300ms.
const SPRING_MS = 300
// Time the row takes to slide clear once the delete runs.
const COMMIT_MS = 180
// Movement before a press becomes a swipe (or means the user is scrolling).
const START_PX = 8

const ACTION_BUTTON_SELECTOR = "button, a, input, textarea, select, [role='button']"
const ACTION_STRIP_SELECTOR = ".swipe-row-action"

/**
 * Row wrapper that adds the phone delete gesture to a list row: pulling left
 * slides the content over a danger action (damped). A pull released past 20%
 * of the row's width latches the row open; the delete itself only runs when the
 * revealed button is tapped. Pulling an open row back to the right (or tapping
 * anywhere else on it) closes it again, and a shorter pull springs back.
 * Above 1024px the gesture stays dormant so the caller's own delete affordance
 * is the only one.
 *
 * The wrapper is the row's box, so its own transform (long-press drag-to-
 * reorder) and the swipe on the inner content never fight over one transform.
 */
export const SwipeToDeleteRow = ({
  onDelete,
  deleteLabel,
  disabled = false,
  className = "",
  style,
  children,
  as: Tag = "div",
  onPointerDown,
  ...rest
}) => {
  const enabled = useMediaQuery(SWIPE_QUERY)
  const rootRef = useRef(null)
  const gestureRef = useRef(null)
  const settleRef = useRef(null)
  const busyRef = useRef(false)
  const openRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [open, setOpenState] = useState(false)

  const widthOf = () => rootRef.current?.clientWidth || 1

  // Offset and progress are written as CSS variables instead of state: the
  // content has to follow every pointermove without a React render.
  const paint = useCallback((offset) => {
    const el = rootRef.current
    if (!el) return
    const width = el.clientWidth || 1
    const offsetAtReveal = Math.max(1, width * REVEAL_RATIO)
    const progress = Math.min(1, Math.abs(offset) / offsetAtReveal)
    el.style.setProperty("--swipe-offset", `${offset}px`)
    el.style.setProperty("--swipe-p", progress.toFixed(3))
  }, [])

  const clearSettle = useCallback(() => {
    if (settleRef.current == null) return
    window.clearTimeout(settleRef.current)
    settleRef.current = null
  }, [])

  useEffect(() => () => clearSettle(), [clearSettle])

  const setOpen = useCallback((next) => {
    openRef.current = next
    setOpenState(next)
    rootRef.current?.classList.toggle("is-open", next)
  }, [])

  // Animate to a resting offset and drop the transition classes once it lands.
  const settleTo = useCallback(
    (offset) => {
      const el = rootRef.current
      if (!el) return
      clearSettle()
      el.classList.add("is-settling")
      paint(offset)
      settleRef.current = window.setTimeout(() => {
        settleRef.current = null
        el.classList.remove("is-settling", "is-committing")
      }, SPRING_MS)
    },
    [clearSettle, paint],
  )

  const openRow = useCallback(() => {
    const el = rootRef.current
    if (!el) return
    setOpen(true)
    settleTo(-(el.clientWidth || 1) * REVEAL_RATIO)
  }, [setOpen, settleTo])

  const closeRow = useCallback(() => {
    if (!openRef.current) return
    setOpen(false)
    settleTo(0)
  }, [setOpen, settleTo])

  // Runs only from the revealed button: slide the row clear, then delete.
  const commit = useCallback(async () => {
    if (busyRef.current || !onDelete) return
    busyRef.current = true
    setBusy(true)
    clearSettle()
    const el = rootRef.current
    if (el) {
      el.classList.add("is-settling", "is-committing")
      paint(-(el.clientWidth || 1))
    }
    await new Promise((resolve) => {
      window.setTimeout(resolve, COMMIT_MS)
    })
    let ok
    try {
      // A handler that reports failure keeps the row open for another try.
      ok = (await onDelete()) !== false
    } catch {
      ok = false
    }
    // Success removes the row; a failure has to reopen it for another try.
    if (ok) return
    busyRef.current = false
    setBusy(false)
    closeRow()
  }, [clearSettle, closeRow, onDelete, paint])

  const handlePointerDown = (event) => {
    onPointerDown?.(event)
    if (!enabled || disabled || busyRef.current || event.defaultPrevented) return
    if (event.button != null && event.button !== 0) return
    // The revealed action owns its own press.
    if (event.target.closest?.(ACTION_STRIP_SELECTOR)) return
    // A closed row's controls own their own presses.
    if (!openRef.current && event.target.closest?.(ACTION_BUTTON_SELECTOR)) return
    clearSettle()
    rootRef.current?.classList.remove("is-settling", "is-committing")
    const fromOpen = openRef.current
    const base = fromOpen ? -widthOf() * REVEAL_RATIO : 0
    // An open row is pulled right to close; a closed row is pulled left to
    // reveal the action.
    gestureRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      active: false,
      fromOpen,
      base,
      offset: base,
    }
  }

  const handlePointerMove = (event) => {
    const gesture = gestureRef.current
    if (!gesture || event.pointerId !== gesture.id) return
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY
    if (!gesture.active) {
      if (Math.abs(dx) < START_PX && Math.abs(dy) < START_PX) return
      // A held row belongs to the caller's drag: never swipe it mid-reorder.
      if (rootRef.current?.classList.contains("is-lifted")) {
        gestureRef.current = null
        return
      }
      // Vertical travel is a scroll, and an open row only closes to the right.
      if (Math.abs(dy) >= Math.abs(dx)) {
        gestureRef.current = null
        return
      }
      if (gesture.fromOpen ? dx < 0 : dx > 0) {
        gestureRef.current = null
        return
      }
      gesture.active = true
      const el = rootRef.current
      el?.classList.add("is-swiping")
      try {
        el?.setPointerCapture?.(event.pointerId)
      } catch {
        // Capture is optional; the drag keeps tracking without it.
      }
    }
    gesture.dx = dx
    gesture.offset = gesture.fromOpen
      ? Math.min(0, gesture.base + dx * DAMPING)
      : Math.max(-widthOf() * REVEAL_RATIO, dx * DAMPING)
    paint(gesture.offset)
  }

  const handlePointerEnd = (event) => {
    const gesture = gestureRef.current
    if (!gesture) return
    if (event && event.pointerId !== gesture.id) return
    gestureRef.current = null
    rootRef.current?.classList.remove("is-swiping")
    const cancelled = event?.type === "pointercancel"
    if (gesture.fromOpen) {
      // A tap on the open row closes it; so does pulling it right past half of
      // the revealed width. A shorter pull springs back open.
      if (!gesture.active) {
        if (!cancelled) closeRow()
        return
      }
      if (!cancelled && gesture.offset > gesture.base * 0.8) {
        closeRow()
        return
      }
      settleTo(gesture.base)
      return
    }
    if (!gesture.active) return
    if (!cancelled && Math.abs(gesture.offset) >= widthOf() * OPEN_RATIO) {
      openRow()
      return
    }
    settleTo(0)
  }

  const cls = [
    "swipe-row",
    open ? "is-open" : "",
    busy ? "is-busy" : "",
    className,
  ].filter(Boolean).join(" ")

  return (
    <Tag
      ref={rootRef}
      className={cls}
      style={style}
      {...rest}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
    >
      <div className="swipe-row-action">
        <Button
          variant="ghost"
          tone="danger-text"
          className="swipe-row-action__button"
          tabIndex={open ? 0 : -1}
          disabled={disabled || busy}
          onClick={() => {
            void commit()
          }}
        >
          {deleteLabel}
        </Button>
      </div>

      <div className="swipe-row-content">{children}</div>
    </Tag>
  )
}
