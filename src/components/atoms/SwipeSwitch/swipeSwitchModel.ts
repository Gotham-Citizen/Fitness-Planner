import type { WheelCommit } from "../../../utils/index"

// Horizontal travel before a press becomes a drag. Short, so the group answers
// the first few pixels of the gesture instead of feeling late.
export const START_PX = 8
// Vertical travel that means the user was scrolling, not swiping.
export const CANCEL_PX = 24
// Horizontal travel has to lead vertical travel by this much before a diagonal
// press is claimed as a tab step.
export const POINTER_HORIZONTAL_BIAS = 1.5
// Fraction of the width that commits the change. A local step is a small
// switch, so it commits sooner than a full page turn (SwipeTabs needs 16% of
// the page)…
export const COMMIT_RATIO = 0.14
// …and it is capped in px, so a wide phone does not need a long sweep for one
// tab.
export const COMMIT_MAX_PX = 56
// …or a flick faster than this (px/ms) commits even over a short distance.
export const COMMIT_VELOCITY = 0.3

// --- Trackpad: two-finger horizontal swipe (`wheel` events with deltaX) ---
// A burst of wheel events is one gesture; it is claimed after this much
// sideways travel…
export const WHEEL_START_PX = 6
// …and counts as released once no event has arrived for this long.
export const WHEEL_END_MS = 180
// After the step commits the burst's momentum keeps arriving; swallow it until
// the stream goes quiet for this long (renewed by every event), slightly longer
// than WHEEL_NEW_SWIPE_GAP_MS so one swipe never steps two items.
export const WHEEL_LOCK_MS = 260
// An in-page group is a short step, so it commits over a short distance.
export const WHEEL_COMMIT_PX = 36
// A quick flick commits even when its total sideways travel is short.
export const WHEEL_COMMIT_VELOCITY = 0.28
// A burst has to be this much more sideways than vertical to claim the
// gesture, and vertical travel has to beat sideways travel by the same ratio to
// take it back — the dead band keeps angled two-finger swipes working while
// vertical scroll jitter never claims them.
export const WHEEL_HORIZONTAL_BIAS = 1.25
// `deltaMode` 1 (lines), from a classic wheel, converted to pixels.
export const WHEEL_LINE_PX = 16

/** A touch/mouse drag across the group, from press to release. */
export type DragGesture = {
  id: number
  startX: number
  startY: number
  lastX: number
  lastAt: number
  velocity: number
  dx: number
  claimed: boolean
}

/** One trackpad burst, and whether it has already committed a step. */
export type WheelBurst = {
  acc: number
  committed: boolean
  /** Set on commit, to tell decaying inertia from the next deliberate swipe. */
  commit?: WheelCommit
}

export type LiveGroup = { index: number; count: number; onCommit?: (index: number) => void }
