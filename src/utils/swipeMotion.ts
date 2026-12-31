import { clamp } from "./math"

// Gesture page turn — shared maths for SwipeTabs and SwipeSwitch.
//
// A page that is pulled sideways behaves like a caterpillar: it stretches
// along the drag axis and thins across it while the finger moves, then
// retracts through the spring, and the spring's overshoot lands as a small
// squash. The same drag progress drives the label gradient, so colour and
// weight move with the stretch instead of snapping at the commit.

// Upper bound on the stretch (7.5%): enough to read as elongation, small
// enough that text keeps its shape.
const MAX_STRETCH = 0.075
// How far the rebound may squash the surface.
const MAX_SQUASH = 0.045
// How much of the drag distance turns into stretch.
const STRETCH_GAIN = 0.16
// Settle spring: a little less damped than the page spring, so a released
// page comes to rest with a visible (but small) rebound.
export const SETTLE_DAMPING = 18


/** Drag state painted onto a swipe surface. */
export type SwipePaint = {
  offset?: number
  width?: number
  follow?: number
  motionSign?: number
}

/** Burst accumulator for trackpad wheel travel. */
export type WheelAccumulator = {
  /** Signed horizontal travel (a reversal within the burst changes its sign). */
  dx: number
  /** Total vertical magnitude, so jitter cannot cancel itself out. */
  dy: number
  /** Time of the last event in the burst. */
  at: number
  /** Time the burst began, for its average horizontal speed. */
  startedAt: number
}

/** A fresh burst accumulator. */
export const emptyWheelAccumulator = (): WheelAccumulator => ({
  dx: 0,
  dy: 0,
  at: Number.NEGATIVE_INFINITY,
  startedAt: 0,
})

/**
 * Stretch factor for a drag offset in px. The surface stretches while it is
 * being pulled (magnitude, so drag direction does not matter). `motionSign`
 * is the direction the surface is travelling in: once the spring overshoots
 * rest the offset's sign flips against it, and that crossing renders as the
 * closing squash rather than as more stretch.
 */
export const stretchOf = (offset: number, width: number, motionSign = 0): number => {
  if (!width || !Number.isFinite(offset)) return 0
  const magnitude = (Math.abs(offset) / width) * STRETCH_GAIN
  const direction = offset === 0 ? 0 : Math.sign(offset)
  const aligned = !motionSign || !direction || direction === motionSign
  return aligned ? clamp(magnitude, 0, MAX_STRETCH) : -clamp(magnitude * 1.3, 0, MAX_SQUASH)
}

/**
 * Writes the gesture onto a surface element as CSS variables; the transform
 * itself lives in `src/index.css` (`.swipe-surface`), so reduced motion can
 * drop the stretch without any JS branch.
 *
 * `follow` is how much of the drag the surface travels (1 = the page follows
 * the finger, a fraction = the surface only tugs toward the gesture).
 */
export const paintSwipeSurface = (
  el: HTMLElement | null | undefined,
  { offset = 0, width = 1, follow = 1, motionSign = 0 }: SwipePaint = {},
): void => {
  if (!el) return
  const rest = Math.abs(offset) < 0.5
  el.style.setProperty("--swipe-dx", `${(offset * follow).toFixed(2)}px`)
  el.style.setProperty("--swipe-stretch", (rest ? 0 : stretchOf(offset, width, motionSign)).toFixed(4))
  el.style.setProperty(
    "--swipe-origin",
    rest ? "center center" : offset < 0 ? "right center" : "left center",
  )
}

/** Clears the gesture variables, leaving the surface at rest. */
export const clearSwipeSurface = (el: HTMLElement | null | undefined): void => {
  if (!el) return
  el.style.removeProperty("--swipe-dx")
  el.style.removeProperty("--swipe-stretch")
  el.style.removeProperty("--swipe-origin")
}

/**
 * True when the press landed inside something that scrolls horizontally (a
 * card rail, a story carousel). Those keep the gesture: a sideways drag there
 * must pan the rail, not turn the page.
 *
 * `scrollDelta` is how much the gesture would change the rail's `scrollLeft`
 * (wheel `deltaX`, or `-dx` for a pointer drag). At a rail's edge there is no
 * pan to perform, so the gesture is handed back to the page pager instead of
 * being swallowed. Pass 0 (pointerdown) to claim any rail that can scroll.
 */
export const startsInHorizontalScroller = (
  target: EventTarget | null | undefined,
  scrollDelta = 0,
): boolean => {
  let el: Element | null = target instanceof Element ? target : null
  while (el && el !== document.body && el !== document.documentElement) {
    if (typeof el.scrollWidth === "number" && el.scrollWidth > el.clientWidth + 2) {
      const { overflowX, overflowY } = getComputedStyle(el)
      if (overflowX === "auto" || overflowX === "scroll") {
        // A box that scrolls vertically is the page column, not a rail: it can
        // report a few pixels of stray inline overflow, and treating that as a
        // rail used to swallow every swipe on the page it belongs to.
        const scrollsVertically = (overflowY === "auto" || overflowY === "scroll")
          && el.scrollHeight > el.clientHeight + 2
        if (!scrollsVertically) {
          const maxScroll = el.scrollWidth - el.clientWidth
          const atRightEdge = scrollDelta > 0 && el.scrollLeft >= maxScroll - 1
          const atLeftEdge = scrollDelta < 0 && el.scrollLeft <= 1
          if (!atRightEdge && !atLeftEdge) return true
        }
      }
    }
    el = el.parentElement
  }
  return false
}

// A burst that pauses longer than this has ended; the next events start a new
// one. Aligned with WHEEL_NEW_SWIPE_GAP_MS so a committed slide's quiet lift
// gap also clears the direction lock, leaving no inertia travel to inherit.
export const WHEEL_BURST_GAP_MS = 240

/**
 * Feeds one wheel event into the burst's direction lock.
 *
 * Horizontal travel keeps its sign so a mid-burst reversal works, while
 * vertical travel adds its magnitude so up/down jitter can never sum to zero
 * and let a small sideways drift claim a vertical scroll.
 */
export const wheelSample = (
  acc: WheelAccumulator,
  { dx, dy, now }: { dx: number; dy: number; now: number },
): WheelAccumulator => {
  if (now - acc.at > WHEEL_BURST_GAP_MS) {
    acc.dx = 0
    acc.dy = 0
    acc.startedAt = now
  }
  acc.dx += dx
  acc.dy += Math.abs(dy)
  acc.at = now
  return acc
}

/** True when horizontal travel has clearly won the burst's direction lock. */
export const wheelIsHorizontal = (acc: WheelAccumulator, startPx: number, bias: number): boolean =>
  Math.abs(acc.dx) >= startPx && Math.abs(acc.dx) > acc.dy * bias

/** True when vertical travel has taken the burst back over. */
export const wheelIsVertical = (acc: WheelAccumulator, bias: number): boolean =>
  acc.dy > Math.abs(acc.dx) * bias

// --- Post-commit momentum lock: one slide is at most one step ---
// A single two-finger slide can ramp up after committing, and its inertia can
// keep arriving for a long time with uneven hitches (a macOS trackpad tail
// regularly leaves 80–150ms gaps between decaying events). A true quiet gap, a
// sustained reversal, or a fresh ramp-up out of a decaying tail starts the next
// slide: speed, elapsed time or a mid-slide hitch never unlocks a live stream,
// so one slide turns one tab while consecutive slides keep turning pages.
export const WHEEL_NEW_SWIPE_GAP_MS = 240
// Mid-gesture reversal inside a live burst needs a firm opposite direction;
// breaking a post-commit lock only needs to clear small jitter.
export const WHEEL_REVERSE_PX = 12
const WHEEL_LOCK_REVERSE_PX = 8
// A new same-direction slide announces itself by growing again once the
// previous slide's momentum has fallen to half its peak. It can start small
// (a finger accelerating from rest) or jump straight into a fast swipe; either
// way it needs sustained growth at a steady event cadence, so stray spikes in
// a long inertia tail never look like that.
const RAMP_MIN_PX = 2
const RAMP_START_MAX_PX = 12
const RAMP_STEP_PX = 4
const RAMP_GROWTH_RATIO = 1.5
const RAMP_MAX_GAP_MS = 40
const RAMP_STEPS = 2

/** What a committed burst remembers so its momentum cannot re-trigger a step. */
export type WheelCommit = {
  at: number
  /** Time of the last wheel event seen while locked. */
  lastEventAt: number
  /** Direction of the wheel deltas that committed (sign of `dx`). */
  direction: number
  /** Opposite-direction travel accumulated in this lock. */
  reverseDx: number
  /** Largest |dx| seen in this stream, for the tail's decay envelope. */
  peakAbsDx: number
  /** Previous same-direction |dx|, for ramp-up comparison. */
  lastAbsDx: number
  /** True once the stream has fallen below half its peak. */
  decaying: boolean
  /** Consecutive growing same-direction events since decay began. */
  rampSteps: number
}

/** True when a wheel event in the momentum lock begins a new deliberate swipe. */
export const wheelStartsNewSwipe = (
  commit: WheelCommit,
  { dx, now }: { dx: number; now: number },
): boolean => {
  const liftGap = now - commit.lastEventAt >= WHEEL_NEW_SWIPE_GAP_MS
  if (dx !== 0 && Math.sign(dx) !== commit.direction) {
    commit.reverseDx += dx
    commit.rampSteps = 0
  } else {
    commit.reverseDx = 0
    const absDx = Math.abs(dx)
    commit.peakAbsDx = Math.max(commit.peakAbsDx, absDx)
    // Only a stream that already decayed can ramp into a new slide; the
    // ramp-up of the slide that just committed is still the same gesture.
    if (!commit.decaying && absDx <= commit.peakAbsDx * 0.5) commit.decaying = true
    const rawGap = Math.max(0, now - commit.lastEventAt)
    if (commit.decaying && rawGap <= RAMP_MAX_GAP_MS) {
      if (absDx >= RAMP_MIN_PX && absDx <= RAMP_START_MAX_PX) {
        // Small renewed motion arms the ramp of the next slide; it still needs
        // a larger follow-up event to confirm (never a single tail bump).
        commit.rampSteps = 1
      } else if (commit.rampSteps > 0 && absDx >= commit.lastAbsDx + RAMP_STEP_PX) {
        // A slide already climbing keeps growing at a steady cadence.
        commit.rampSteps += 1
      } else if (absDx >= commit.lastAbsDx * RAMP_GROWTH_RATIO
        && absDx >= commit.lastAbsDx + RAMP_STEP_PX) {
        // A fast second slide can start with a large jump; arm its ramp, then
        // confirm with one more growing event.
        commit.rampSteps = 1
      } else {
        commit.rampSteps = 0
      }
    } else {
      commit.rampSteps = 0
    }
    commit.lastAbsDx = absDx
  }
  commit.lastEventAt = now
  return liftGap
    || Math.abs(commit.reverseDx) >= WHEEL_LOCK_REVERSE_PX
    || commit.rampSteps >= RAMP_STEPS
}

// An inner tab group (`SwipeSwitch`) and the outer page pager (`SwipeTabs`)
// listen to the same wheel stream. When the inner group claims a gesture it
// tells the pager to drop any partial travel it accumulated before the claim,
// so the pager cannot act on that gesture or carry it into the next one.
const wheelClaimListeners = new Set<() => void>()

/** Notify outer wheel listeners that an inner group claimed this gesture. */
export const notifyWheelClaimed = (): void => {
  wheelClaimListeners.forEach((listener) => listener())
}

/** Listen for inner wheel claims; returns an unsubscribe function. */
export const onWheelClaimed = (listener: () => void): (() => void) => {
  wheelClaimListeners.add(listener)
  return () => {
    wheelClaimListeners.delete(listener)
  }
}

// When the outer pager turns a page, an inner `SwipeSwitch` on the destination
// page can mount before that physical swipe's inertia has stopped. It never saw
// the events that committed the page turn, so without sharing the commit lock
// it would treat the leftover momentum as its own first swipe (e.g. Journal →
// Stats(Volume) → Ready in one gesture).
let wheelPageCommit: WheelCommit | null = null

/** Share the outer pager's post-commit momentum lock with inner tab groups. */
export const notifyWheelPageCommitted = (commit: WheelCommit): void => {
  wheelPageCommit = commit
}

/** Release the shared page-commit lock. */
export const clearWheelPageCommit = (): void => {
  wheelPageCommit = null
}

/**
 * True when this event still belongs to a page turn's momentum and should be
 * swallowed by an inner group. Returns false once a quiet gap, reversal or fresh
 * ramp begins the next deliberate gesture (releasing the shared lock).
 * Vertical events are swallowed without unlocking so the page can still scroll.
 */
export const wheelInPageCommitMomentum = (
  { dx, now }: { dx: number; now: number },
  vertical: boolean,
): boolean => {
  const commit = wheelPageCommit
  if (!commit) return false
  if (vertical) {
    commit.lastEventAt = now
    commit.rampSteps = 0
    return true
  }
  if (wheelStartsNewSwipe(commit, { dx, now })) {
    wheelPageCommit = null
    return false
  }
  return true
}

/**
 * Average horizontal speed of the burst in px/ms. A burst average (rather than
 * a single event's delta/dt) keeps a 1ms jitter spike from committing a page
 * turn; same-tick events have no elapsed time and return 0.
 */
export const wheelVelocity = (acc: WheelAccumulator, now: number): number => {
  const elapsed = now - acc.startedAt
  return elapsed > 0 ? Math.abs(acc.dx) / elapsed : 0
}

/** Drag progress in pages: 1 means "one page toward the next". */
export const swipeProgress = (offset: number, width: number): number => {
  if (!width) return 0
  return clamp(-offset / width, -1, 1)
}
