// Tiny damped-spring animator for gesture-driven motion (tab swipes). The
// constants are the ones the design asks for: stiffness 240, damping 22.
export const SPRING_STIFFNESS = 240
export const SPRING_DAMPING = 22

/**
 * Runs a spring from `from` to `to` on the next animation frames and reports
 * every intermediate position. `velocity` is in px per second. Returns a stop
 * function; stopping leaves the element wherever it is.
 */
export type SpringToArgs = {
  from: number
  to: number
  velocity?: number
  stiffness?: number
  damping?: number
  mass?: number
  onUpdate?: (value: number) => void
  onRest?: () => void
}

export const springTo = ({
  from,
  to,
  velocity = 0,
  stiffness = SPRING_STIFFNESS,
  damping = SPRING_DAMPING,
  mass = 1,
  onUpdate,
  onRest,
}: SpringToArgs): (() => void) => {
  if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
    onUpdate?.(to)
    onRest?.()
    return () => {}
  }

  let position = Number(from) || 0
  let speed = Number(velocity) || 0
  let cancelled = false
  let frame = 0
  let last = performance.now()

  const step = (now: number): void => {
    if (cancelled) return
    // Clamp long frames (tab switch, background tab) so the integration stays
    // stable instead of exploding.
    const dt = Math.min(0.032, Math.max(0, (now - last) / 1000))
    last = now
    const sub = 4
    const h = dt / sub
    for (let i = 0; i < sub; i += 1) {
      const accel = (-stiffness * (position - to) - damping * speed) / mass
      speed += accel * h
      position += speed * h
    }
    if (Math.abs(position - to) < 0.5 && Math.abs(speed) < 6) {
      onUpdate?.(to)
      onRest?.()
      return
    }
    onUpdate?.(position)
    frame = window.requestAnimationFrame(step)
  }

  frame = window.requestAnimationFrame(step)
  return () => {
    cancelled = true
    window.cancelAnimationFrame(frame)
  }
}
