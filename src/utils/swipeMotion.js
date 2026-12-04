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

const clamp = (min, max, value) => Math.min(max, Math.max(min, value))

/**
 * Stretch factor for a drag offset in px. The surface stretches while it is
 * being pulled (magnitude, so drag direction does not matter). `motionSign`
 * is the direction the surface is travelling in: once the spring overshoots
 * rest the offset's sign flips against it, and that crossing renders as the
 * closing squash rather than as more stretch.
 */
export const stretchOf = (offset, width, motionSign = 0) => {
  if (!width || !Number.isFinite(offset)) return 0
  const magnitude = (Math.abs(offset) / width) * STRETCH_GAIN
  const direction = offset === 0 ? 0 : Math.sign(offset)
  const aligned = !motionSign || !direction || direction === motionSign
  return aligned ? clamp(0, MAX_STRETCH, magnitude) : -clamp(0, MAX_SQUASH, magnitude * 1.3)
}

/**
 * Writes the gesture onto a surface element as CSS variables; the transform
 * itself lives in `src/index.css` (`.swipe-surface`), so reduced motion can
 * drop the stretch without any JS branch.
 *
 * `follow` is how much of the drag the surface travels (1 = the page follows
 * the finger, a fraction = the surface only tugs toward the gesture).
 */
export const paintSwipeSurface = (el, { offset = 0, width = 1, follow = 1, motionSign = 0 } = {}) => {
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
export const clearSwipeSurface = (el) => {
  if (!el) return
  el.style.removeProperty("--swipe-dx")
  el.style.removeProperty("--swipe-stretch")
  el.style.removeProperty("--swipe-origin")
}

/**
 * True when the press landed inside something that scrolls horizontally (a
 * card rail, a story carousel). Those keep the gesture: a sideways drag there
 * must pan the rail, not turn the page.
 */
export const startsInHorizontalScroller = (target) => {
  let el = target instanceof Element ? target : null
  while (el && el !== document.body && el !== document.documentElement) {
    if (typeof el.scrollWidth === "number" && el.scrollWidth > el.clientWidth + 2) {
      const overflowX = getComputedStyle(el).overflowX
      if (overflowX === "auto" || overflowX === "scroll") return true
    }
    el = el.parentElement
  }
  return false
}

/** Drag progress in pages: 1 means "one page toward the next". */
export const swipeProgress = (offset, width) => {
  if (!width) return 0
  return clamp(-1, 1, -offset / width)
}
