// React
import { useCallback, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

import type { ReactNode } from "react"

import { useDialogFocus } from "../../../hooks/index"

import { BottomSheetCloseContext } from "./BottomSheetCloseContext"
import { useSheetDismiss } from "./useSheetDismiss"

import "./BottomSheet.css"

const SPRING_STIFFNESS = 260
const SPRING_DAMPING = 24
const OVERLAY_TARGET = 0.45
const CLOSE_DURATION_MS = 220

const prefersReducedMotion = () => (
  typeof window !== "undefined"
  && typeof window.matchMedia === "function"
  && window.matchMedia("(prefers-reduced-motion: reduce)").matches
)

/**
 * Shared bottom-sheet shell: overlay + sheet + grab handle.
 * Animates in with a spring and animates out before calling onClose.
 *
 * Structure note: the dimming layer (`.sheet-overlay-bg`) is a SIBLING of
 * the sheet, not its parent. Putting `opacity` on the sheet's ancestor
 * would make the whole panel translucent, because `opacity` composites
 * the entire subtree. The overlay only dims the page behind the sheet.
 *
 * Focus follows the shared dialog contract (`useDialogFocus`): trapped in the
 * sheet, background inert, restored to the opener on close.
 */
type BottomSheetProps = {
  label: string
  onClose?: () => void
  children?: ReactNode
}

export const BottomSheet = ({ label, onClose, children }: BottomSheetProps) => {
  const overlayRef = useRef<HTMLDivElement | null>(null)
  const sheetRef = useRef<HTMLDivElement | null>(null)
  const rafRef = useRef<number | null>(null)
  const closingRef = useRef(false)
  const mountedRef = useRef(true)
  const [rendered, setRendered] = useState(true)

  const stopRaf = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const applyFrame = useCallback((yProgress: number, overlayOpacity: number) => {
    const sheet = sheetRef.current
    const overlay = overlayRef.current
    if (sheet) {
      sheet.style.transform = `translateY(${yProgress * 100}%)`
      // Only the entrance easing fades the sheet itself; it converges to 1,
      // so the fully-open panel is always opaque.
      sheet.style.opacity = String(1 - yProgress * 0.08)
    }
    if (overlay) {
      // The dim layer is its own node, so this opacity never affects the sheet.
      overlay.style.opacity = String(overlayOpacity)
    }
  }, [])

  const animateOpen = useCallback(() => {
    stopRaf()
    if (prefersReducedMotion()) {
      applyFrame(0, OVERLAY_TARGET)
      return
    }
    let y = 1
    let v = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000)
      last = now
      const a = -SPRING_STIFFNESS * y - SPRING_DAMPING * v
      v += a * dt
      y += v * dt
      const overlay = OVERLAY_TARGET * (1 - Math.max(0, Math.min(1, y)))
      if (Math.abs(y) < 0.001 && Math.abs(v) < 0.001) {
        applyFrame(0, OVERLAY_TARGET)
        rafRef.current = null
        return
      }
      applyFrame(Math.max(0, y), overlay)
      rafRef.current = requestAnimationFrame(step)
    }
    applyFrame(1, 0)
    rafRef.current = requestAnimationFrame(step)
  }, [applyFrame, stopRaf])

  const requestClose = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true
    stopRaf()
    if (prefersReducedMotion()) {
      applyFrame(1, 0)
      if (mountedRef.current) setRendered(false)
      onClose?.()
      return
    }
    const sheet = sheetRef.current
    const overlay = overlayRef.current
    const startY = (() => {
      if (!sheet) return 0
      const m = /translateY\(([-\d.]+)%\)/.exec(sheet.style.transform || "")
      return m ? Math.max(0, Math.min(1, parseFloat(m[1]) / 100)) : 0
    })()
    const startOpacity = overlay
      ? parseFloat(overlay.style.opacity || "0.45") || OVERLAY_TARGET
      : OVERLAY_TARGET
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / CLOSE_DURATION_MS)
      const eased = 1 - Math.pow(1 - t, 3)
      const y = startY + (1 - startY) * eased
      const opacity = startOpacity * (1 - eased)
      applyFrame(y, opacity)
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step)
      } else {
        rafRef.current = null
        if (mountedRef.current) setRendered(false)
        onClose?.()
      }
    }
    rafRef.current = requestAnimationFrame(step)
  }, [applyFrame, onClose, stopRaf])

  useSheetDismiss(requestClose)
  useDialogFocus(sheetRef)

  useEffect(() => {
    mountedRef.current = true
    animateOpen()
    return () => {
      mountedRef.current = false
      stopRaf()
    }
  }, [animateOpen, stopRaf])

  if (!rendered) return null
  if (typeof document === "undefined") return null

  // Portalled to <body>: the sheet must sit above the mobile tab bar and the
  // page layers (which clip and stack their own subtrees), so it cannot be
  // rendered inside the page that opened it.
  return createPortal(
    <BottomSheetCloseContext.Provider value={requestClose}>
      <div
        className="sheet-overlay rir-sheet-overlay"
        onClick={requestClose}
      >
        <div
          ref={overlayRef}
          className="sheet-overlay-bg"
          style={{ opacity: 0 }}
          aria-hidden="true"
        />
        <div
          ref={sheetRef}
          className="sheet rir-sheet"
          role="dialog"
          aria-modal="true"
          aria-label={label}
          onClick={(e) => e.stopPropagation()}
          style={{ transform: "translateY(100%)", opacity: 1 }}
        >
          <div className="grab" aria-hidden="true"></div>
          {children}
        </div>
      </div>
    </BottomSheetCloseContext.Provider>,
    document.body,
  )
}