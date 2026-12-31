import type { WheelCommit } from "../../../utils/index"

// Horizontal travel before a press becomes a tab drag. Kept short: the page
// has to answer the first few pixels of a real swipe, or the start of the
// gesture reads as lag.
export const START_PX = 8
// Vertical travel that means the user was scrolling, not swiping.
export const CANCEL_PX = 24
// Horizontal travel has to lead vertical travel by this much before a diagonal
// press is claimed as a page turn (and yields back to scrolling if it doesn't).
export const POINTER_HORIZONTAL_BIAS = 1.5
// Distance (fraction of the width) that commits the page change. Kept low so
// a deliberate but short thumb swipe still turns the page instead of snapping
// back — that snap-back is what reads as "the swipe didn't work".
export const COMMIT_RATIO = 0.16
// A flick faster than this (px/ms) commits even over a short distance.
export const COMMIT_VELOCITY = 0.32
// Rubber-band factor at the first/last tab.
export const EDGE_DAMPING = 0.32
// Presses this close to the left edge belong to PagePush's back swipe (keep in
// sync with its SWIPE_EDGE_PX), not to the page turn.
export const BACK_EDGE_PX = 24

// --- Trackpad: two-finger horizontal swipe (`wheel` events with deltaX) ---
// A burst of wheel events is one gesture. It is claimed as a page drag after
// this much horizontal travel…
export const WHEEL_START_PX = 6
// …and counts as released once no event has arrived for this long. Long enough
// for a slow two-finger swipe to keep its travel, short enough that a burst
// which did not commit springs back soon after the fingers lift.
export const WHEEL_END_MS = 180
// After the turn commits, the burst's momentum keeps arriving. Swallow it until
// the stream goes quiet for this long (renewed by every event), slightly longer
// than WHEEL_NEW_SWIPE_GAP_MS so one swipe can never turn two pages.
export const WHEEL_LOCK_MS = 260
// Commit distance cap for wide windows: 16% of 1440px would be a 230px swipe.
export const WHEEL_COMMIT_MAX_PX = 80
// A quick flick commits even when its total sideways travel is short.
export const WHEEL_COMMIT_VELOCITY = 0.28
// A wheel burst has to be this much more sideways than vertical to claim the
// gesture, and vertical travel has to beat sideways travel by the same ratio to
// take it back — a dead band that keeps an angled two-finger swipe working
// while a vertical scroll with sideways jitter never claims it.
export const WHEEL_HORIZONTAL_BIAS = 1.25
// `deltaMode` 1 (lines), from a classic wheel, converted to pixels.
export const WHEEL_LINE_PX = 16

/** A touch/mouse page drag, from the press to the release. */
export type DragGesture = {
  id: number
  startX: number
  startY: number
  lastX: number
  lastAt: number
  velocity: number
  dx: number
  active: boolean
  /** A step between two stops of the same bottom tab: nothing is painted. */
  soft?: boolean
}

/** One trackpad burst: how far the page is shown, the travel accumulated, and
    whether it has already turned the page. */
export type WheelBurst = {
  shown: number
  acc: number
  committed: boolean
  /** Set on commit, to tell decaying inertia from the next deliberate swipe. */
  commit?: WheelCommit
}

/** True when a step runs between two stops that live in the same bottom tab. */
export const isSoftStep = (pairs: readonly string[][], from?: string, to?: string) => (
  Boolean(from) && Boolean(to) && from !== to
  && pairs.some((pair) => pair.includes(from as string) && pair.includes(to as string))
)
