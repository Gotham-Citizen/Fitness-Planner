// Tuning constants. ITEM_HEIGHT must stay in sync with --day-wheel-item-h
// in DayWheel.css.
export const ITEM_HEIGHT = 44
export const FRICTION = 0.94
export const MIN_VELOCITY = 0.02
export const MAX_VELOCITY = 3
export const TAP_SLOP = 6
export const SAMPLE_MS = 90
export const SNAP_MS = 180
const VIBRATE_MS = 8
const VIBRATE_THROTTLE_MS = 45

export type WheelDragOptions = {
  count: number
  valueIndex: number
  onCommit?: (index: number) => void
  disabled?: boolean
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Ease-out curve for the snap; `t` is the 0–1 progress of the animation. */
export const easeOutCubic = (t: number) => 1 - ((1 - t) ** 3)

export const prefersReducedMotion = () => (
  typeof window !== "undefined"
  && typeof window.matchMedia === "function"
  && window.matchMedia("(prefers-reduced-motion: reduce)").matches
)

// Haptics live at module scope: one guarded helper shared by the wheel, with
// a clock that throttles ticks so momentum cannot buzz continuously. Kept out
// of the hook body so no drag callback depends on a render-scoped ref.
let lastVibrateAt = 0

export const vibrateNow = () => {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return
  try {
    navigator.vibrate(VIBRATE_MS)
  } catch {
    // Some browsers expose vibrate but reject calls outside a user gesture.
  }
}

export const vibrateTick = () => {
  const now = performance.now()
  if (now - lastVibrateAt < VIBRATE_THROTTLE_MS) return
  lastVibrateAt = now
  vibrateNow()
}
