// A movement's gif frame flies from its card to the workout list icon when the
// movement is added to a list. The path is a quadratic bezier arc, the frame
// shrinks and fades on the way, and the icon reacts when it lands (see
// WorkoutListIcon).

/** Fired on the target icon when a frame arrives. */
export const LIST_ICON_ARRIVE = "workout-list-icon-arrive"

/** Flight time in milliseconds. */
export const FLY_MS = 600

type Point = { x: number; y: number }

// Frames in the air. The icon keeps its old number until the last one lands,
// so the count moves when the frame arrives, not when the save replies.
let inFlight = 0

/** True while a frame is flying to the icon. */
export const isFlightInProgress = (): boolean => inFlight > 0

const arcAt = (from: Point, control: Point, to: Point, t: number): Point => {
  const u = 1 - t
  return {
    x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
  }
}

// Smooth start and stop along the path.
const ease = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

const frameNode = (source: HTMLImageElement | HTMLCanvasElement): HTMLElement => {
  if (source instanceof HTMLCanvasElement) {
    // A cloned canvas has no pixels; copy them instead.
    const copy = document.createElement("canvas")
    copy.width = source.width
    copy.height = source.height
    copy.className = "list-fly-img"
    copy.getContext("2d")?.drawImage(source, 0, 0)
    return copy
  }
  const copy = source.cloneNode(true) as HTMLImageElement
  copy.className = "list-fly-img"
  copy.removeAttribute("loading")
  copy.alt = ""
  return copy
}

/**
 * Sends the frame of a card's media to the workout list icon. The icon lands
 * even when there is nothing to show or motion is reduced, so the count still
 * reacts to the add.
 */
export const flyFrameToList = (mediaEl: HTMLElement | null | undefined): void => {
  if (typeof document === "undefined") return
  const target = document.querySelector<HTMLElement>("[data-list-fly-target]")
  if (!target) return
  const source = mediaEl?.querySelector<HTMLImageElement | HTMLCanvasElement>("img, canvas")
  const reduced = typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  if (!source || reduced) {
    target.dispatchEvent(new CustomEvent(LIST_ICON_ARRIVE))
    return
  }
  const from = source.getBoundingClientRect()
  const to = target.getBoundingClientRect()
  if (from.width < 1 || to.width < 1) return

  const start: Point = { x: from.left + from.width / 2, y: from.top + from.height / 2 }
  const end: Point = { x: to.left + to.width / 2, y: to.top + to.height / 2 }
  // The arc bows above the straight line, wider on wide screens.
  const lift = Math.min(140, Math.max(56, Math.abs(end.x - start.x) * 0.35))
  const control: Point = { x: (start.x + end.x) / 2, y: Math.min(start.y, end.y) - lift }
  const endSize = Math.max(14, to.width * 0.6)

  const layer = document.createElement("div")
  layer.className = "list-fly-layer"
  const frame = document.createElement("div")
  frame.className = "list-fly-frame"
  frame.style.left = `${from.left}px`
  frame.style.top = `${from.top}px`
  frame.style.width = `${from.width}px`
  frame.style.height = `${from.height}px`
  frame.appendChild(frameNode(source))
  layer.appendChild(frame)
  document.body.appendChild(layer)

  const steps = 24
  const frames: Keyframe[] = []
  for (let i = 0; i <= steps; i += 1) {
    const t = ease(i / steps)
    const point = arcAt(start, control, end, t)
    const scale = 1 - (1 - endSize / from.width) * Math.min(1, t / 0.92)
    frames.push({
      offset: i / steps,
      transform: `translate(${point.x - start.x}px, ${point.y - start.y}px) scale(${scale})`,
      opacity: t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28),
    })
  }

  inFlight += 1
  const animation = frame.animate(frames, { duration: FLY_MS, easing: "linear", fill: "forwards" })
  animation.onfinish = () => {
    layer.remove()
    inFlight = Math.max(0, inFlight - 1)
    target.dispatchEvent(new CustomEvent(LIST_ICON_ARRIVE))
  }
  animation.oncancel = () => {
    layer.remove()
    inFlight = Math.max(0, inFlight - 1)
  }
}
