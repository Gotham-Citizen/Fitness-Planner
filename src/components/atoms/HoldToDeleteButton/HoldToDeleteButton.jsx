// React
import { useCallback, useEffect, useRef, useState } from "react"

// Styles
import "./HoldToDeleteButton.css"

const DEFAULT_HOLD_MS = 1500
const DEFAULT_ROLLBACK_MS = 300
const DEFAULT_SHAKE_AT = 0.5
const DEFAULT_SHAKE_PX = 4
const COMPLETE_MS = 450

const clamp01 = (value) => Math.min(1, Math.max(0, value))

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
  type = "button",
  children,
  ...rest
}) => {
  const [progress, setProgress] = useState(0)
  const [phase, setPhase] = useState("idle") // idle | holding | rollback | completing | done
  const progressRef = useRef(0)
  const rafRef = useRef(null)
  const startRef = useRef(0)
  const completedRef = useRef(false)
  const pointerIdRef = useRef(null)

  const clearRaf = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const setProgressValue = useCallback((value) => {
    const next = clamp01(value)
    progressRef.current = next
    setProgress(next)
  }, [])

  const finish = useCallback(async () => {
    if (completedRef.current) return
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
  }, [clearRaf, onConfirm, setProgressValue])

  const startRollback = useCallback((from) => {
    clearRaf()
    if (from <= 0) {
      setPhase("idle")
      setProgressValue(0)
      return
    }
    const start = performance.now()
    const duration = Math.max(1, rollbackDuration)
    setPhase("rollback")
    const tick = (now) => {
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

  const stopHold = useCallback((shouldRollback = true) => {
    if (phase === "completing" || phase === "done" || completedRef.current) return
    if (phase !== "holding") return
    pointerIdRef.current = null
    if (shouldRollback) startRollback(progressRef.current)
    else {
      clearRaf()
      setPhase("idle")
      setProgressValue(0)
    }
  }, [clearRaf, phase, setProgressValue, startRollback])

  const startHold = useCallback((pointerId) => {
    if (disabled || busy || phase === "holding" || phase === "completing" || completedRef.current) return
    clearRaf()
    completedRef.current = false
    pointerIdRef.current = pointerId ?? null
    startRef.current = performance.now()
    setPhase("holding")
    setProgressValue(0)
    const tick = (now) => {
      const elapsed = now - startRef.current
      const next = clamp01(elapsed / Math.max(1, holdDuration))
      setProgressValue(next)
      if (next >= 1) {
        rafRef.current = null
        void finish()
        return
      }
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }, [busy, clearRaf, disabled, finish, holdDuration, phase, setProgressValue])

  useEffect(() => () => clearRaf(), [clearRaf])

  const isHolding = phase === "holding"
  const isCompleting = phase === "completing"
  const shaking = isHolding && progress >= shakeAt
  const isDisabled = disabled || busy || isCompleting

  const cls = [
    "hold-delete-button",
    `${variant}-button`,
    size,
    tone,
    isHolding ? "is-holding" : "",
    shaking ? "is-shaking" : "",
    phase === "rollback" ? "is-rolling-back" : "",
    isCompleting ? "is-completing" : "",
    className,
  ].filter(Boolean).join(" ")

  const handlePointerDown = (e) => {
    if (e.button != null && e.button !== 0) return
    if (isDisabled) return
    if (e.currentTarget.setPointerCapture) {
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
    }
    startHold(e.pointerId)
  }

  const handlePointerUp = (e) => {
    if (pointerIdRef.current != null && e.pointerId !== pointerIdRef.current) return
    stopHold(true)
  }

  const handlePointerCancel = (e) => {
    if (pointerIdRef.current != null && e.pointerId !== pointerIdRef.current) return
    stopHold(true)
  }

  const handleLostPointerCapture = () => {
    if (phase === "holding") stopHold(true)
  }

  const handleKeyDown = (e) => {
    if (e.key !== " " && e.key !== "Enter") return
    if (e.repeat) return
    e.preventDefault()
    startHold("keyboard")
  }

  const handleKeyUp = (e) => {
    if (e.key !== " " && e.key !== "Enter") return
    e.preventDefault()
    stopHold(true)
  }

  const handleBlur = () => {
    if (phase === "holding") stopHold(true)
  }

  const style = {
    "--hold-progress": String(progress),
    "--hold-shake-px": `${shakePx}px`,
  }

  return (
    <button
      type={type}
      className={cls}
      style={style}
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
  )
}