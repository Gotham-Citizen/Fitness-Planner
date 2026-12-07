/* Width of the left edge strip that starts a back swipe. */
export const SWIPE_EDGE_PX = 24
/* Horizontal travel before a press becomes a drag. */
export const SWIPE_START_PX = 6
/* Horizontal travel that means the press was a page scroll instead. */
export const SWIPE_CANCEL_PX = 24
/* The page underneath enters from this far left (parallax). */
export const SWIPE_PARALLAX_PX = 60
/* How dark the entering page starts, clearing to 0 at full progress. */
export const SWIPE_DIM = 0.45
/* Snap / settle animation length after release. */
export const SWIPE_SETTLE_MS = 240
/* Clicks this soon after a swipe are treated as the tail of that gesture. */
export const CLICK_GUARD_MS = 500
/* Settled page snapshots kept for the gesture preview. */
export const SNAPSHOT_LIMIT = 12

/** An in-flight back swipe, from the edge press to the release. */
export type SwipeGesture = {
  id: number
  startX: number
  startY: number
  dx: number
  active: boolean
  snapshot: Element
  layer: HTMLDivElement | null
  dim: HTMLDivElement | null
}

/* Static copy of a page for the back-swipe preview: no ids, no chrome of its
   own, and no re-running entry animations when it is shown. */
export const cloneForPreview = (node: Element): Element => {
  const clone = node.cloneNode(true) as Element
  clone.removeAttribute("id")
  clone.querySelectorAll("[id]").forEach((el: Element) => el.removeAttribute("id"))
  // A card keeps the morph's view-transition names inline while the detail is
  // being opened; a second copy of those names aborts the next morph.
  clone.querySelectorAll<HTMLElement>('[style*="view-transition-name"]').forEach((el) => {
    el.style.setProperty("view-transition-name", "")
  })
  clone.querySelectorAll<HTMLElement>(".staggered-entry").forEach((el) => {
    el.style.animation = "none"
  })
  // cloneNode copies attributes, not media state: a cloned <video autoplay loop>
  // keeps playing even while it is still detached (muted is a property the
  // clone does not inherit). Snapshotting a page with a meme video would then
  // replay its audio off-screen long after the page was closed, so previews
  // stay static and silent.
  clone.querySelectorAll("video").forEach((video) => {
    video.autoplay = false
    video.removeAttribute("autoplay")
    video.muted = true
    video.setAttribute("muted", "")
    video.pause()
  })

  return clone
}

export const prefersReducedMotion = () => (
  typeof window !== "undefined"
  && typeof window.matchMedia === "function"
  && window.matchMedia("(prefers-reduced-motion: reduce)").matches
)
