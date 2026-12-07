// React
import { useCallback, useEffect, useRef, useState } from "react"

import type { PointerEvent as ReactPointerEvent } from "react"

// Components
import { ACTION_STRIP_SELECTOR, CLOSE_PX, COMMIT_MS, CONTENT_SELECTOR, OPEN_RATIO, REVEAL_RATIO, SPRING_MS, START_PX } from "./swipeToDeleteRowModel"

/** A pull on the row, from pointerdown to release. */
type RowSwipe = {
  id: number
  startX: number
  startY: number
  dx: number
  active: boolean
  /** An open row is pulled again to close it. */
  fromOpen: boolean
  /** Where the content rests while this pull starts. */
  base: number
}

/** Everything the row pull reads from the row wrapper. */
export type UseRowSwipeArgs = {
  enabled: boolean
  disabled?: boolean
  /** Return `false` (or throw) to keep the row open for another try. */
  onDelete?: () => boolean | void | Promise<boolean | void>
  /** The caller's own press handler (long-press drag-to-reorder). */
  onPointerDown?: (event: ReactPointerEvent<HTMLElement>) => void
}

/**
 * The phone delete gesture: the content slides over the danger action by the
 * distance the finger moves, whichever way the pull starts. Released past 10%
 * of the row's width the row latches open; pulling an open row by a short
 * distance (or tapping it anywhere else) closes it again.
 *
 * Offset and progress are written as CSS variables: the content has to follow
 * every pointermove without a React render. `swiping` is React state as well,
 * so an unrelated render mid-gesture cannot drop the class that paints the
 * action strip.
 */
export const useRowSwipe = ({
  enabled,
  disabled,
  onDelete,
  onPointerDown,
}: UseRowSwipeArgs) => {
  const rootRef = useRef<HTMLElement | null>(null)
  const gestureRef = useRef<RowSwipe | null>(null)
  const settleRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const busyRef = useRef(false)
  const openRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [open, setOpenState] = useState(false)
  const [swiping, setSwiping] = useState(false)

  const widthOf = () => rootRef.current?.clientWidth || 1

  const paint = useCallback((offset: number) => {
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

  const setOpen = useCallback((next: boolean) => {
    openRef.current = next
    setOpenState(next)
    rootRef.current?.classList.toggle("is-open", next)
  }, [])

  // Animate to a resting offset and drop the transition classes once it lands.
  const settleTo = useCallback(
    (offset: number) => {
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

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    onPointerDown?.(event)
    if (!enabled || disabled || busyRef.current || event.defaultPrevented) return
    if (event.button != null && event.button !== 0) return
    const target = event.target as Element | null
    // The revealed action owns its own press.
    if (target?.closest?.(ACTION_STRIP_SELECTOR)) return
    // The whole content row starts the pull — its buttons and fields included.
    // Nothing is claimed here, so a press that never travels still clicks its
    // control; only movement past START_PX becomes a swipe.
    if (target !== rootRef.current && !target?.closest?.(CONTENT_SELECTOR)) return
    clearSettle()
    rootRef.current?.classList.remove("is-settling", "is-committing")
    const fromOpen = openRef.current
    const base = fromOpen ? -widthOf() * REVEAL_RATIO : 0
    gestureRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      active: false,
      fromOpen,
      base,
    }
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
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
      // Vertical travel is a scroll, not a pull on the row.
      if (Math.abs(dy) >= Math.abs(dx)) {
        gestureRef.current = null
        return
      }
      gesture.active = true
      const el = rootRef.current
      el?.classList.add("is-swiping")
      setSwiping(true)
      try {
        el?.setPointerCapture?.(event.pointerId)
      } catch {
        // Capture is optional; the drag keeps tracking without it.
      }
    }
    // The row took this gesture, so the page pager and the back swipe above it
    // must not act on the same drag.
    event.stopPropagation()
    gesture.dx = dx
    // Either direction is a pull: the content travels toward the action by the
    // distance the finger moves, so a left or a right swipe both reveal it, and
    // a pull on an open row brings it back.
    const reveal = widthOf() * REVEAL_RATIO
    const travel = Math.min(reveal, Math.abs(dx))
    paint(gesture.fromOpen ? -(reveal - travel) : -travel)
  }

  const handlePointerEnd = (event?: ReactPointerEvent<HTMLElement>) => {
    const gesture = gestureRef.current
    if (!gesture) return
    if (event && event.pointerId !== gesture.id) return
    gestureRef.current = null
    rootRef.current?.classList.remove("is-swiping")
    setSwiping(false)
    const cancelled = event?.type === "pointercancel"
    if (gesture.fromOpen) {
      // A tap on the open row closes it; so does a short pull in either
      // direction. A shorter pull springs back open.
      if (!gesture.active) {
        if (!cancelled) closeRow()
        return
      }
      if (!cancelled && Math.abs(gesture.dx) >= CLOSE_PX) {
        closeRow()
        return
      }
      settleTo(gesture.base)
      return
    }
    if (!gesture.active) return
    if (!cancelled && Math.abs(gesture.dx) >= widthOf() * OPEN_RATIO) {
      openRow()
      return
    }
    settleTo(0)
  }

  return {
    rootRef,
    busy,
    open,
    swiping,
    commit,
    pointerHandlers: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerEnd,
      onPointerCancel: handlePointerEnd,
    },
  }
}
