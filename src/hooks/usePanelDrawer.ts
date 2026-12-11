import { useEffect, useRef, useState } from "react"

// Types
import type { TouchEvent as ReactTouchEvent } from "react"

import { useEscapeToClose } from "./useEscapeToClose"

/**
 * Shared FAB + overlay-drawer mechanics (exercise library, recovery panel).
 * The panel starts folded on every viewport; the FAB's `open()` reveals it
 * as a fixed right-side drawer over a backdrop. On small screens (<=900px)
 * Escape, backdrop click, and swipe-right close it, and background scroll is
 * locked while it is open. `collapse()` folds only the mobile slide-in, so
 * selection flows can keep the desktop drawer open.
 */
export const usePanelDrawer = () => {
  // Panel visibility: folded (closed) by default on all viewports,
  // just like on mobile — the FAB opens it on demand.
  const [panelOpen, setPanelOpen] = useState(false)
  // Mobile drawer: controls the slide-in animation on <=900px.
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [isSmall, setIsSmall] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 900px)").matches
      : false,
  )

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined
    const mq = window.matchMedia("(max-width: 900px)")
    const onChange = (e: MediaQueryListEvent) => {
      setIsSmall(e.matches)
      if (!e.matches) {
        setDrawerOpen(false)
      } else {
        setPanelOpen(false)
      }
    }
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange)
      return () => mq.removeEventListener("change", onChange)
    }
    // Safari < 14 fallback
    mq.addListener(onChange)
    return () => mq.removeListener(onChange)
  }, [])

  // Lock background scroll while the drawer covers a small screen.
  useEffect(() => {
    if (!panelOpen) return undefined
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    // The page-push layer carries will-change: transform, which traps
    // position:fixed descendants inside it. Drop it while a panel is open so
    // the drawer can cover the header and bottom tab bar (viewport-fixed).
    document.body.classList.add("panel-open")
    return () => {
      document.body.style.overflow = prev
      document.body.classList.remove("panel-open")
    }
  }, [panelOpen])

  const touchStartRef = useRef<{ x: number; y: number } | null>(null)

  const open = () => {
    setPanelOpen(true)
    setDrawerOpen(true)
  }

  const close = () => {
    setPanelOpen(false)
    setDrawerOpen(false)
  }

  const collapse = () => {
    setDrawerOpen(false)
  }

  // Escape closes the mobile slide-in drawer — via the shared dismiss stack,
  // so a modal opened above it (e.g. SavePanel from the movement detail)
  // closes first instead of both layers going at once.
  useEscapeToClose(close, isSmall && drawerOpen)

  // Swipe-right on the drawer folds it back (small screens only).
  const onTouchStart = (e: ReactTouchEvent) => {
    const touch = e.touches?.[0]
    if (!touch) return
    touchStartRef.current = { x: touch.clientX, y: touch.clientY }
  }

  const onTouchEnd = (e: ReactTouchEvent) => {
    const start = touchStartRef.current
    touchStartRef.current = null
    if (!start) return
    const touch = e.changedTouches?.[0]
    if (!touch) return
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (dx > 60 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      setDrawerOpen(false)
      setPanelOpen(false)
    }
  }

  return { panelOpen, drawerOpen, isSmall, open, close, collapse, onTouchStart, onTouchEnd }
}
