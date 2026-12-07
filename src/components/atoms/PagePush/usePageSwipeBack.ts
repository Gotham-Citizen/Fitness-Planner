// React
import { useCallback, useRef } from "react"

import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, RefObject } from "react"

import type { SwipeGesture } from "./pagePushModel"
import {
  CLICK_GUARD_MS,
  prefersReducedMotion,
  SWIPE_CANCEL_PX,
  SWIPE_DIM,
  SWIPE_EDGE_PX,
  SWIPE_PARALLAX_PX,
  SWIPE_SETTLE_MS,
  SWIPE_START_PX,
} from "./pagePushModel"

/** Everything the back swipe reads from the page stack. */
export type UsePageSwipeBackArgs = {
  rootRef: RefObject<HTMLDivElement | null>
  pageKey: string
  canGoBack: boolean
  /** The page stack passes null while no back handler is attached. */
  onBack?: (() => void) | null
  /** pageKey -> detached clone of the page that page covered. */
  snapshotsRef: RefObject<Map<string, Element>>
  /** When the last settling navigation landed, so its animation is skipped. */
  instantAtRef: RefObject<number>
}

/**
 * Back swipe from the left edge: dragging right moves the current page with
 * the pointer, revealing a snapshot of the page that was covered by the last
 * forward push. Releasing past half the viewport width settles into a real
 * back navigation; releasing earlier springs the page back.
 */
export const usePageSwipeBack = ({
  rootRef,
  pageKey,
  canGoBack,
  onBack,
  snapshotsRef,
  instantAtRef,
}: UsePageSwipeBackArgs) => {
  const swipeRef = useRef<SwipeGesture | null>(null)
  const suppressClickAtRef = useRef(0)

  const blockTouchMove = useCallback((event: TouchEvent) => {
    if (swipeRef.current?.active) event.preventDefault()
  }, [])

  const clearSwipeDom = useCallback(() => {
    const root: HTMLDivElement | null = rootRef.current
    if (!root) return
    root.classList.remove("is-swiping")
    root.querySelectorAll(":scope > .page-push-back").forEach((el) => el.remove())
    root.querySelectorAll<HTMLElement>(":scope > .page-push-layer").forEach((el) => {
      el.style.transform = ""
      el.style.transition = ""
    })
    root.removeEventListener("touchmove", blockTouchMove)
  }, [blockTouchMove, rootRef])

  const applySwipe = useCallback((dx: number) => {
    const root: HTMLDivElement | null = rootRef.current
    const gesture = swipeRef.current
    if (!root || !gesture) return
    const width = root.clientWidth || window.innerWidth || 1
    const progress = Math.min(1, Math.max(0, dx / width))
    const enter = root.querySelector<HTMLElement>(":scope > .page-push-enter")
    if (enter) enter.style.transform = `translate3d(${dx}px, 0, 0)`
    if (gesture.layer) {
      gesture.layer.style.transform = `translate3d(${(-SWIPE_PARALLAX_PX * (1 - progress)).toFixed(2)}px, 0, 0)`
    }
    if (gesture.dim) {
      gesture.dim.style.opacity = String(SWIPE_DIM * (1 - progress))
    }
  }, [rootRef])

  const mountBackLayer = useCallback((gesture: SwipeGesture) => {
    const root = rootRef.current
    if (!root || !gesture.snapshot) return
    const layer = document.createElement("div")
    layer.className = "page-push-back"
    layer.setAttribute("aria-hidden", "true")

    const clone = gesture.snapshot.cloneNode(true) as HTMLElement
    clone.className = "page-push-clone"
    clone.setAttribute("aria-hidden", "true")
    clone.setAttribute("inert", "")

    const dim = document.createElement("div")
    dim.className = "page-push-back-dim"
    dim.style.opacity = String(SWIPE_DIM)

    layer.appendChild(clone)
    layer.appendChild(dim)
    // Appended, never spliced between React's own layers: the layer stacks by
    // z-index, so document order does not matter.
    root.appendChild(layer)

    gesture.layer = layer
    gesture.dim = dim
    gesture.layer.style.transform = `translate3d(${-SWIPE_PARALLAX_PX}px, 0, 0)`
  }, [rootRef])

  const endSwipe = useCallback((commit: boolean) => {
    const root: HTMLDivElement | null = rootRef.current
    const gesture = swipeRef.current
    if (!root || !gesture) return
    swipeRef.current = null
    suppressClickAtRef.current = performance.now()

    const enter = root.querySelector<HTMLElement>(":scope > .page-push-enter")
    const ease = "cubic-bezier(0.32, 0.72, 0, 1)"
    const settle = prefersReducedMotion() ? 0 : SWIPE_SETTLE_MS

    if (enter) {
      enter.style.transition = settle ? `transform ${settle}ms ${ease}` : "none"
      enter.style.transform = commit ? "translate3d(100%, 0, 0)" : "translate3d(0, 0, 0)"
    }
    if (gesture.layer) {
      gesture.layer.style.transition = settle ? `transform ${settle}ms ${ease}` : "none"
      gesture.layer.style.transform = commit
        ? "translate3d(0, 0, 0)"
        : `translate3d(${-SWIPE_PARALLAX_PX}px, 0, 0)`
    }
    if (gesture.dim) {
      gesture.dim.style.transition = settle ? `opacity ${settle}ms ease-out` : "none"
      gesture.dim.style.opacity = commit ? "0" : String(SWIPE_DIM)
    }

    root.removeEventListener("touchmove", blockTouchMove)

    window.setTimeout(() => {
      if (commit) {
        // The page is already off-screen; hand over without a second animation.
        instantAtRef.current = performance.now()
        onBack?.()
        // React swaps the active layer on the next commit; drop the snapshot
        // layer right after so it never stays behind the new page.
        window.setTimeout(clearSwipeDom, 0)
      } else {
        clearSwipeDom()
      }
    }, settle)
  }, [blockTouchMove, clearSwipeDom, instantAtRef, onBack, rootRef])

  const handlePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!canGoBack) return
    if (event.button != null && event.button > 0) return
    if (event.clientX > SWIPE_EDGE_PX) return
    if (swipeRef.current) return
    const snapshot = snapshotsRef.current.get(pageKey)
    if (!snapshot) return
    swipeRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      active: false,
      snapshot,
      layer: null,
      dim: null,
    }
    const root = rootRef.current
    try {
      root?.setPointerCapture?.(event.pointerId)
    } catch {
      // Pointer capture is a nicety; the gesture still works without it.
    }
    root?.addEventListener("touchmove", blockTouchMove, { passive: false })
  }, [blockTouchMove, canGoBack, pageKey, rootRef, snapshotsRef])

  const handlePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = swipeRef.current
    if (!gesture || event.pointerId !== gesture.id) return
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY

    if (!gesture.active) {
      if (Math.abs(dy) > SWIPE_CANCEL_PX && Math.abs(dy) > Math.abs(dx)) {
        // A vertical scroll, not a back swipe.
        swipeRef.current = null
        rootRef.current?.removeEventListener("touchmove", blockTouchMove)
        return
      }
      if (dx < SWIPE_START_PX || Math.abs(dx) < Math.abs(dy)) return
      gesture.active = true
      rootRef.current?.classList.add("is-swiping")
      mountBackLayer(gesture)
    }

    gesture.dx = Math.max(0, dx)
    applySwipe(gesture.dx)
  }, [applySwipe, blockTouchMove, mountBackLayer, rootRef])

  const handlePointerEnd = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = swipeRef.current
    if (!gesture || event.pointerId !== gesture.id) return
    if (!gesture.active) {
      swipeRef.current = null
      rootRef.current?.removeEventListener("touchmove", blockTouchMove)
      return
    }
    const width = rootRef.current?.clientWidth || window.innerWidth
    endSwipe(gesture.dx > width / 2 && event.type !== "pointercancel")
  }, [blockTouchMove, endSwipe, rootRef])

  const handleClickCapture = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    if (performance.now() - suppressClickAtRef.current > CLICK_GUARD_MS) return
    // Swallow only the click that closes out the swipe itself.
    suppressClickAtRef.current = 0
    event.preventDefault()
    event.stopPropagation()
  }, [])

  // Drops an in-flight gesture without touching the DOM (a page change owns
  // the layers from here on).
  const cancelSwipe = useCallback(() => {
    swipeRef.current = null
  }, [])

  return {
    clearSwipeDom,
    cancelSwipe,
    handlePointerDown,
    handlePointerMove,
    handlePointerEnd,
    handleClickCapture,
  }
}
