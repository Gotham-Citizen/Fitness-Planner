import { type MouseEvent as ReactMouseEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom"

import { applyCssStyle } from "../../../utils/index"

import "./BurstButton.css"

import { Button, type ButtonProps } from ".."

/** One particle: its position on screen and the vector it flies along. */
type BurstDot = {
  id: string
  x: number
  y: number
  tx: number
  ty: number
  color: string
}

const DOT_COUNT = 12
const BURST_DISTANCE = 40 // Distance dots travel outward from the button edge.
const BURST_MS = 750 // Slightly longer than the 700ms fly animation before cleanup.
const PRESS_MS = 420
type BurstButtonProps = Omit<ButtonProps, "children" | "className" | "disabled" | "onClick"> & {
  /** Delay before the click fires, so the burst reads first. */
  burstDelay?: number
  className?: string
  disabled?: boolean
  onClick?: (event: ReactMouseEvent<HTMLButtonElement>) => void
  children?: ReactNode
}

const BURST_COLORS = [
  "#ff4d6d",
  "#ff9f1c",
  "#ffd166",
  "#06d6a0",
  "#3a86ff",
  "#9b5de5",
]

/**
 * Action button with a scale-up pop and radiating particle burst on click.
 * Composes the base Button so variant styles and focus rings stay consistent.
 */
export const BurstButton = ({
  burstDelay = 0,
  className = "",
  disabled = false,
  onClick,
  children,
  ...rest
}: BurstButtonProps) => {
  const [pressed, setPressed] = useState(false)
  const [dots, setDots] = useState<BurstDot[]>([])
  const idRef = useRef(0)
  const pressTimerRef = useRef<number | null>(null)
  const cleanupTimersRef = useRef<number[]>([])
  const lockedRef = useRef(false)

  useEffect(() => {
    const timers = cleanupTimersRef
    return () => {
      if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current)
      timers.current.forEach((t) => window.clearTimeout(t))
      timers.current = []
    }
  }, [])

  const spawnBurst = useCallback((el: HTMLElement) => {
    const rect = el.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const hw = rect.width / 2
    const hh = rect.height / 2

    const batch: BurstDot[] = Array.from({ length: DOT_COUNT }, (_, i) => {
      const rad = ((Math.PI * 2) / DOT_COUNT) * i
      const dx = Math.cos(rad)
      const dy = Math.sin(rad)
      // Distance from the center to the button's bounding box edge along this angle.
      const edge = Math.min(
        Math.abs(dx) < 1e-6 ? Infinity : hw / Math.abs(dx),
        Math.abs(dy) < 1e-6 ? Infinity : hh / Math.abs(dy),
      )
      return {
        id: `${Date.now()}-${idRef.current++}`,
        x: cx + dx * edge,
        y: cy + dy * edge,
        tx: dx * BURST_DISTANCE,
        ty: dy * BURST_DISTANCE,
        color: BURST_COLORS[i % BURST_COLORS.length],
      }
    })

    setDots((d) => [...d, ...batch])
    const t = window.setTimeout(() => {
      cleanupTimersRef.current = cleanupTimersRef.current.filter((id) => id !== t)
      setDots((d) => d.filter((dot) => !batch.some((b) => b.id === dot.id)))
    }, BURST_MS)
    cleanupTimersRef.current.push(t)
  }, [])

  const handleClick = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      if (disabled || lockedRef.current) return
      setPressed(true)
      if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current)
      pressTimerRef.current = window.setTimeout(() => setPressed(false), PRESS_MS)
      spawnBurst(e.currentTarget)

      if (burstDelay > 0) {
        lockedRef.current = true
        const timer = window.setTimeout(() => {
          cleanupTimersRef.current = cleanupTimersRef.current.filter((id) => id !== timer)
          lockedRef.current = false
          onClick?.(e)
        }, burstDelay)
        cleanupTimersRef.current.push(timer)
        return
      }

      onClick?.(e)
    },
    [burstDelay, disabled, onClick, spawnBurst],
  )

  const cls = ["burst-button", pressed ? "is-pressed" : "", className]
    .filter(Boolean)
    .join(" ")

  return (
    <>
      <Button className={cls} disabled={disabled} onClick={handleClick} {...rest}>
        {children}
      </Button>
      {dots.length > 0 &&
        createPortal(
          dots.map((d) => (
            <span
              key={d.id}
              ref={(el) => applyCssStyle(el, {
                left: d.x,
                top: d.y,
                "--tx": `${d.tx}px`,
                "--ty": `${d.ty}px`,
                "--dot-color": d.color,
              })}
              className="burst-dot"
              aria-hidden="true"
            />
          )),
          document.body,
        )}
    </>
  )
}
