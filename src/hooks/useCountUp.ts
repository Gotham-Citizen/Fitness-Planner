// React
import { useEffect, useState } from "react"

// Default run length of the journal's count-up numbers.
const DEFAULT_DURATION = 900

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3)

const prefersReducedMotion = () => (
  typeof window !== "undefined"
  && typeof window.matchMedia === "function"
  && window.matchMedia("(prefers-reduced-motion: reduce)").matches
)

/**
 * Counts a displayed number from `from` (0 by default) up to `target` with
 * ease-out, so a metric "wakes up" when its card enters the page. The value
 * lands exactly on `target` and stays there. Non-finite targets settle at 0
 * (callers show a placeholder instead) and reduced-motion users get the final
 * value at once. Pass `start: false` to hold the count until the card is
 * scrolled into view, and `from` to open the count on a realistic floor
 * instead of zero (bodyweight starts at 40 kg).
 */
/** Tuning for one count-up run. */
export type CountUpOptions = {
  duration?: number
  delay?: number
  start?: boolean
  from?: number
}

export const useCountUp = (
  target: number,
  { duration = DEFAULT_DURATION, delay = 0, start = true, from = 0 }: CountUpOptions = {},
): number => {
  const to = Number.isFinite(target) ? target : 0
  const base = Number.isFinite(from) ? from : 0
  const [value, setValue] = useState(base)

  useEffect(() => {
    if (!start) return undefined
    if (duration <= 0 || prefersReducedMotion()) {
      const settle = window.setTimeout(() => setValue(to), 0)
      return () => window.clearTimeout(settle)
    }
    let raf = 0
    let beginAt = 0
    const tick = (now: number) => {
      if (!beginAt) beginAt = now
      const t = Math.min(1, (now - beginAt) / duration)
      setValue(base + (to - base) * easeOutCubic(t))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    const kick = window.setTimeout(() => {
      raf = requestAnimationFrame(tick)
    }, delay)
    return () => {
      window.clearTimeout(kick)
      cancelAnimationFrame(raf)
    }
  }, [to, base, duration, delay, start])

  return value
}
