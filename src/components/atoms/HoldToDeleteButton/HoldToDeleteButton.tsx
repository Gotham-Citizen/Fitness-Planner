// React
import { type ButtonHTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";

// Libraries
import { useTranslation } from "react-i18next"

// Utils
import { applyCssStyle } from "../../../utils/index"

// Styles
import "./HoldToDeleteButton.css"

const DEFAULT_HOLD_MS = 1500
const DEFAULT_ROLLBACK_MS = 300
const DEFAULT_SHAKE_AT = 0.5
const DEFAULT_SHAKE_PX = 4
const COMPLETE_MS = 450

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

export type HoldToDeleteButtonProps = {
  /** Called when the hold completes. Return `false` to reject and roll back. */
  onConfirm?: () => boolean | void | Promise<boolean | void>
  holdDuration?: number
  rollbackDuration?: number
  shakeAt?: number
  shakePx?: number
  variant?: string
  tone?: string
  size?: string | null
  /** Visible text when no children are given. */
  label?: ReactNode
  ariaLabel?: string
  title?: string
  disabled?: boolean
  busy?: boolean
  className?: string
  type?: "button" | "submit" | "reset"
  children?: ReactNode
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onCopy" | "type" | "className" | "children" | "title">

/**
 * Hold-to-confirm destructive button. Press and hold to fill the background
 * left-to-right; completing the hold triggers onConfirm. Releasing early rolls
 * progress back to 0. Used for delete actions to prevent accidental taps.
 */
export const HoldToDeleteButton = ({
  onConfirm,
  holdDuration = DEFAULT_HOLD_MS,
  rollbackDuration = DEFAULT_ROLLBACK_MS,
  shakeAt = DEFAULT_SHAKE_AT,
  shakePx = DEFAULT_SHAKE_PX,
  variant = "ghost",
  tone = "danger-text",
  size = null,
  label,
  ariaLabel,
  title,
  disabled = false,
  busy = false,
  className = "",
  style: incomingStyle,
  type = "button",
  children,
  ...rest
}: HoldToDeleteButtonProps) => {
  const { t } = useTranslation()
  const [progress, setProgress] = useState(0)
  const [phase, setPhase] = useState("idle") // idle | holding | rollback | completing | done
  // Spoken status for screen readers; the visual hold fill stays the same.
  const [announcement, setAnnouncement] = useState("")
  const announcedRef = useRef(0) // 0 = none, 1 = start, 2 = halfway
  const progressRef = useRef(0)
  const rafRef = useRef<number | null>(null)
  const startRef = useRef(0)
  const completedRef = useRef(false)
  const pointerIdRef = useRef<string | number | null>(null)

  const clearRaf = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const setProgressValue = useCallback((value: number) => {
    const next = clamp01(value)
    progressRef.current = next
    setProgress(next)
  }, [])

  const finish = useCallback(async () => {
    completedRef.current = true
    clearRaf()
    setProgressValue(1)
    setPhase("completing")
    let ok = false
    try {
      const result = await onConfirm?.()
      ok = result !== false
    } catch {
      // Keep ok=false on thrown errors.
    }
    if (ok) {
      setAnnouncement(t("a11y.holdConfirmed"))
      window.setTimeout(() => {
        completedRef.current = false
        pointerIdRef.current = null
        setPhase("idle")
        setProgressValue(0)
      }, COMPLETE_MS)
      return
    }
    completedRef.current = false
    pointerIdRef.current = null
    setPhase("idle")
    setProgressValue(0)
  }, [clearRaf, onConfirm, setProgressValue, t])

  const startRollback = useCallback((from: number) => {
    clearRaf()
    if (from <= 0) {
      setPhase("idle")
      setProgressValue(0)
      return
    }
    const start = performance.now()
    const duration = Math.max(1, rollbackDuration)
    setPhase("rollback")
    const tick = (now: number) => {
      const t = clamp01((now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const next = from * (1 - eased)
      setProgressValue(next)
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        rafRef.current = null
        setPhase("idle")
        setProgressValue(0)
      }
    }
    rafRef.current = requestAnimationFrame(tick)
  }, [clearRaf, rollbackDuration, setProgressValue])

  const stopHold = useCallback(() => {
    if (phase === "completing" || phase === "done" || completedRef.current) return
    if (phase !== "holding") return
    pointerIdRef.current = null
    startRollback(progressRef.current)
  }, [phase, startRollback])

  const startHold = useCallback((pointerId: string | number) => {
    if (disabled || busy || phase === "holding" || phase === "completing" || completedRef.current) return
    clearRaf()
    completedRef.current = false
    pointerIdRef.current = pointerId ?? null
    startRef.current = performance.now()
    announcedRef.current = 1
    setAnnouncement(t("a11y.holdStart"))
    setPhase("holding")
    setProgressValue(0)
    const tick = (now: number) => {
      const elapsed = now - startRef.current
      const next = clamp01(elapsed / Math.max(1, holdDuration))
      setProgressValue(next)
      if (announcedRef.current === 1 && next >= 0.5) {
        announcedRef.current = 2
        setAnnouncement(t("a11y.holdHalf"))
      }
      if (next >= 1) {
        rafRef.current = null
        void finish()
        return
      }
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }, [busy, clearRaf, disabled, finish, holdDuration, phase, setProgressValue, t])

  useEffect(() => () => clearRaf(), [clearRaf])

  const isHolding = phase === "holding"
  const isCompleting = phase === "completing"
  const shaking = isHolding && progress >= shakeAt
  const isDisabled = disabled || busy || isCompleting

  const cls = [
    "hold-delete-button",
    // Shared destructive-button look (no hover repaint); see Button.css.
    "delete-button",
    `${variant}-button`,
    size,
    tone,
    isHolding ? "is-holding" : "",
    shaking ? "is-shaking" : "",
    phase === "rollback" ? "is-rolling-back" : "",
    isCompleting ? "is-completing" : "",
    className,
  ].filter(Boolean).join(" ")

  const handlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button != null && e.button !== 0) return
    if (isDisabled) return
    if (e.currentTarget.setPointerCapture) {
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
    }
    startHold(e.pointerId)
  }

  const handlePointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current != null && e.pointerId !== pointerIdRef.current) return
    stopHold()
  }

  const handlePointerCancel = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current != null && e.pointerId !== pointerIdRef.current) return
    stopHold()
  }

  const handleLostPointerCapture = () => {
    if (phase === "holding") stopHold()
  }

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== " " && e.key !== "Enter") return
    if (e.repeat) return
    e.preventDefault()
    startHold("keyboard")
  }

  const handleKeyUp = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== " " && e.key !== "Enter") return
    e.preventDefault()
    stopHold()
  }

  const handleBlur = () => {
    if (phase === "holding") stopHold()
  }

  const style = {
    "--hold-progress": String(progress),
    "--hold-shake-px": `${shakePx}px`,
    ...incomingStyle,
  }

  return (
    <>
      {/* Before the button so `button:last-child` selectors keep matching it.
          Outside the button so the spoken text never joins its accessible name. */}
      <span className="visually-hidden" role="status" aria-live="polite">{announcement}</span>
      <button
        type={type}
        ref={(el) => applyCssStyle(el, style)}
        className={cls}
        disabled={isDisabled}
        aria-label={ariaLabel}
        title={title}
        aria-busy={busy || isCompleting ? "true" : undefined}
        data-hold-phase={phase}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerUp}
        onLostPointerCapture={handleLostPointerCapture}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onBlur={handleBlur}
        onContextMenu={(e) => e.preventDefault()}
        {...rest}
      >
        <span className="hold-delete-fill" aria-hidden="true" />
        <span className="hold-delete-content">{children ?? label}</span>
      </button>
    </>
  )
}