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
// The row travels 60% of the finger, so the pull feels weighted.
const DAMPING = 0.6
// Pull past 40% of the row's width to commit the delete.
const COMMIT_RATIO = 0.4
// Release short of the threshold: spring back over 300ms.
const SPRING_MS = 300
// Time the row takes to slide clear once the delete commits.
const COMMIT_MS = 180
// Movement before a press becomes a swipe (or means the user is scrolling).
const START_PX = 8

const ACTION_BUTTON_SELECTOR = "button, a, input, textarea, select, [role='button']"

/**
 * Row wrapper that adds the phone delete gesture to a list row: pulling left
 * slides the content over a danger action (damped, and enlarged as it is
 * revealed). A pull released before 40% of the row's width springs back.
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
  const [busy, setBusy] = useState(false)

  const widthOf = () => rootRef.current?.clientWidth || 1

  // Offset and progress are written as CSS variables instead of state: the
  // content has to follow every pointermove without a React render.
  const paint = useCallback((offset) => {
    const el = rootRef.current
    if (!el) return
    const width = el.clientWidth || 1
    const offsetAtCommit = Math.max(1, width * COMMIT_RATIO * DAMPING)
    const progress = Math.min(1, Math.abs(offset) / offsetAtCommit)
    el.style.setProperty("--swipe-offset", `${offset}px`)
    el.style.setProperty("--swipe-p", progress.toFixed(3))
  }, [])

  const clearSettle = useCallback(() => {
    if (settleRef.current == null) return
    window.clearTimeout(settleRef.current)
    settleRef.current = null
  }, [])

  useEffect(() => () => clearSettle(), [clearSettle])

  const springBack = useCallback(() => {
    const el = rootRef.current
    if (!el) return
    clearSettle()
    el.classList.add("is-settling")
    paint(0)
    settleRef.current = window.setTimeout(() => {
      settleRef.current = null
      el.classList.remove("is-settling", "is-committing")
    }, SPRING_MS)
  }, [clearSettle, paint])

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
    springBack()
  }, [clearSettle, onDelete, paint, springBack])

  const handlePointerDown = (event) => {
    onPointerDown?.(event)
    if (!enabled || disabled || busyRef.current || event.defaultPrevented) return
    if (event.button != null && event.button !== 0) return
    // Controls inside the row own their own presses.
    if (event.target.closest?.(ACTION_BUTTON_SELECTOR)) return
    clearSettle()
    rootRef.current?.classList.remove("is-settling", "is-committing")
    gestureRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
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
      if (Math.abs(dx) < START_PX && Math.abs(dy) < START_PX) return
      // A held row belongs to the caller's drag: never swipe it mid-reorder.
      if (rootRef.current?.classList.contains("is-lifted")) {
        gestureRef.current = null
        return
      }
      // Vertical travel is a scroll (or the row's own long-press reorder), and
      // a rightward pull is the page's edge gesture, so neither deletes.
      if (Math.abs(dy) >= Math.abs(dx) || dx > 0) {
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
    paint(Math.max(-widthOf(), dx * DAMPING))
  }

  const handlePointerEnd = (event) => {
    const gesture = gestureRef.current
    if (!gesture) return
    if (event && event.pointerId !== gesture.id) return
    gestureRef.current = null
    rootRef.current?.classList.remove("is-swiping")
    if (!gesture.active) return
    const cancelled = event?.type === "pointercancel"
    if (!cancelled && Math.abs(gesture.dx) >= widthOf() * COMMIT_RATIO) {
      void commit()
      return
    }
    springBack()
  }

  const cls = ["swipe-row", busy ? "is-busy" : "", className].filter(Boolean).join(" ")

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
      <div className="swipe-row-action" aria-hidden="true">
        <Button
          variant="ghost"
          tone="danger-text"
          className="swipe-row-action__button"
          tabIndex={-1}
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
