// React
import { useRef } from "react"

import type { PointerEvent } from "react"

// Components
import { SWIPE_CANCEL_PX, SWIPE_EDGE_PX, SWIPE_SETTLE_MS, SWIPE_START_PX } from "./editWorkoutModel"

/** One edge swipe, from pointerdown until it is released or cancelled. */
type SwipeDrag = {
  id: number
  startX: number
  startY: number
  /** How far the page has been pulled; only meaningful once active. */
  dx: number
  active: boolean
}

/**
 * Edge back swipe for a full-page panel: a drag that starts in the left gutter
 * pulls the panel with the finger and closes it once it passes half the width;
 * anything shorter springs back.
 */
export const useSwipeClose = (onClose: () => void) => {
  const pageRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<SwipeDrag | null>(null)

  const resetDragStyles = (page: HTMLDivElement | null) => {
    if (!page) return
    page.classList.remove("is-swiping")
    page.style.transition = ""
    page.style.transform = ""
  }

  const handleSwipeDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button != null && event.button > 0) return
    if (event.clientX > SWIPE_EDGE_PX) return
    // Rows own their pointer drags (reorder) and buttons own their taps.
    const target = event.target as Element | null
    if (target?.closest?.("button, a, input, textarea, select, [role='button'], .sortable-row")) return
    dragRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      active: false,
    }
  }

  const handleSwipeMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    const page = pageRef.current
    if (!drag || !page || event.pointerId !== drag.id) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.active) {
      if (Math.abs(dy) > SWIPE_CANCEL_PX && Math.abs(dy) > Math.abs(dx)) {
        dragRef.current = null
        return
      }
      if (dx < SWIPE_START_PX || Math.abs(dx) < Math.abs(dy)) return
      drag.active = true
      page.classList.add("is-swiping")
    }
    drag.dx = Math.max(0, dx)
    page.style.transform = `translate3d(${drag.dx}px, 0, 0)`
  }

  const handleSwipeUp = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || (event && event.pointerId !== drag.id)) return
    dragRef.current = null
    const page = pageRef.current
    if (!drag.active || !page) return
    const width = page.clientWidth || window.innerWidth || 1
    const commit = drag.dx > width / 2 && event?.type !== "pointercancel"
    const reduced = typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    page.classList.remove("is-swiping")
    if (reduced) {
      resetDragStyles(page)
      if (commit) onClose?.()
      return
    }
    page.style.transition = `transform ${SWIPE_SETTLE_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`
    page.style.transform = commit ? "translate3d(100%, 0, 0)" : ""
    window.setTimeout(() => {
      if (commit) {
        resetDragStyles(page)
        onClose?.()
      } else {
        page.style.transition = ""
      }
    }, SWIPE_SETTLE_MS)
  }

  return {
    pageRef,
    swipeHandlers: {
      onPointerDown: handleSwipeDown,
      onPointerMove: handleSwipeMove,
      onPointerUp: handleSwipeUp,
      onPointerCancel: handleSwipeUp,
    },
  }
}
