// React
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"

// Styles
import "./PagePush.css"

/* Must stay in sync with the animation duration in PagePush.css. */
const EXIT_MS = 350

/* ---------- Back-swipe gesture ---------- */
/* Width of the left edge strip that starts a back swipe. */
const SWIPE_EDGE_PX = 24
/* Horizontal travel before a press becomes a drag. */
const SWIPE_START_PX = 6
/* Horizontal travel that means the press was a page scroll instead. */
const SWIPE_CANCEL_PX = 24
/* The page underneath enters from this far left (parallax). */
const SWIPE_PARALLAX_PX = 60
/* How dark the entering page starts, clearing to 0 at full progress. */
const SWIPE_DIM = 0.45
/* Snap / settle animation length after release. */
const SWIPE_SETTLE_MS = 240
/* Clicks this soon after a swipe are treated as the tail of that gesture. */
const CLICK_GUARD_MS = 500
/* Settled page snapshots kept for the gesture preview. */
const SNAPSHOT_LIMIT = 12

/* Static copy of a page for the back-swipe preview: no ids, no chrome of its
   own, and no re-running entry animations when it is shown. */
const cloneForPreview = (node) => {
  const clone = node.cloneNode(true)
  clone.removeAttribute("id")
  clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"))
  // A card keeps the morph's view-transition names inline while the detail is
  // being opened; a second copy of those names aborts the next morph.
  clone.querySelectorAll('[style*="view-transition-name"]').forEach((el) => {
    el.style.viewTransitionName = ""
  })
  clone.querySelectorAll(".staggered-entry").forEach((el) => {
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

const prefersReducedMotion = () => (
  typeof window !== "undefined"
  && typeof window.matchMedia === "function"
  && window.matchMedia("(prefers-reduced-motion: reduce)").matches
)

/**
 * Direction-aware page container.
 *
 * A deeper page (`depth` grows) pushes over the old one: the new page slides
 * in from the right while the old page drifts left and dims. A shallower page
 * pops back: the leaving page slides right and the page underneath returns
 * from -90px with its dim clearing. Only top-level screens (depth 0: the
 * tabs, meme page, auth gate) switch instantly; sibling sub-pages such as
 * account → plan-schedule still push, in the forward direction.
 *
 * The outgoing page keeps its component instance: it is still the active
 * layer during the commit that brings the new props, and the switch happens
 * in a layout effect, so the new page and the exit layer are in place before
 * the browser paints. The exit layer keeps rendering the element the old
 * page last rendered (old props) under a stable uid, never a fresh uid per
 * render.
 *
 * Rapid navigation drops the pending exit layer, turns the current page into
 * the exit layer, and restarts the animation. Reduced motion switches in a
 * single layer.
 *
 * Back swipe (`canGoBack` / `onBack`): dragging right from the left edge
 * moves the current page with the pointer. A snapshot of the page that was
 * covered by the last forward push is shown underneath, entering from a 60px
 * parallax offset and brightening as the drag progresses. Releasing past half
 * the viewport width settles into a real back navigation; releasing earlier
 * springs the page back. Only the left edge starts the gesture, so back
 * buttons and the browser's own back handling keep working unchanged.
 */
export const PagePush = ({
  pageKey,
  depth,
  directionHint = null,
  canGoBack = false,
  onBack = null,
  // Both pages of this navigation share elements (a card morph, and the same
  // morph reversed on the way back); switch layers without sliding.
  morph = false,
  children,
  className = "",
}) => {
  const [transition, setTransition] = useState(() => ({
    active: { uid: 0, key: pageKey, depth, node: children },
    nextUid: 1,
    direction: "none",
    exits: [],
  }))
  // The element the page rendered last; the exit layer shows exactly that.
  const lastChildrenRef = useRef(children)

  const isCurrent = pageKey === transition.active.key && depth === transition.active.depth
  // While the new props are pending, keep rendering the old page so its
  // instance is not torn down before the transition is prepared.
  const activeNode = isCurrent ? children : transition.active.node

  /* ---------- Gesture refs ---------- */
  const rootRef = useRef(null)
  const swipeRef = useRef(null)
  // pageKey -> detached clone of the page that was covered when that page was
  // pushed in. Used as the preview shown behind a back swipe.
  const snapshotsRef = useRef(new Map())
  // Timestamp of a swipe that has already animated its own "back" movement, so
  // the navigation it triggers must not play the pop animation again.
  const instantAtRef = useRef(0)
  const suppressClickAtRef = useRef(0)

  /* ---------- Gesture chrome ---------- */

  const blockTouchMove = useCallback((event) => {
    if (swipeRef.current?.active) event.preventDefault()
  }, [])

  const clearSwipeDom = useCallback(() => {
    const root = rootRef.current
    if (!root) return
    root.classList.remove("is-swiping")
    root.querySelectorAll(":scope > .page-push-back").forEach((el) => el.remove())
    root.querySelectorAll(":scope > .page-push-layer").forEach((el) => {
      el.style.transform = ""
      el.style.transition = ""
    })
    root.removeEventListener("touchmove", blockTouchMove)
  }, [blockTouchMove])

  const applySwipe = useCallback((dx) => {
    const root = rootRef.current
    const gesture = swipeRef.current
    if (!root || !gesture) return
    const width = root.clientWidth || window.innerWidth || 1
    const progress = Math.min(1, Math.max(0, dx / width))
    const enter = root.querySelector(":scope > .page-push-enter")
    if (enter) enter.style.transform = `translate3d(${dx}px, 0, 0)`
    if (gesture.layer) {
      gesture.layer.style.transform = `translate3d(${(-SWIPE_PARALLAX_PX * (1 - progress)).toFixed(2)}px, 0, 0)`
    }
    if (gesture.dim) {
      gesture.dim.style.opacity = String(SWIPE_DIM * (1 - progress))
    }
  }, [])

  const mountBackLayer = useCallback((gesture) => {
    const root = rootRef.current
    if (!root || !gesture.snapshot) return
    const layer = document.createElement("div")
    layer.className = "page-push-back"
    layer.setAttribute("aria-hidden", "true")

    const clone = gesture.snapshot.cloneNode(true)
    clone.className = "page-push-clone"
    clone.setAttribute("aria-hidden", "true")
    clone.setAttribute("inert", "")

    const dim = document.createElement("div")
    dim.className = "page-push-back-dim"
    dim.style.opacity = String(SWIPE_DIM)

    layer.appendChild(clone)
    layer.appendChild(dim)
    // Appended, never spliced between React's own layers: the layer stacks by
    // z-index, so document order does not matter.
    root.appendChild(layer)

    gesture.layer = layer
    gesture.dim = dim
    gesture.layer.style.transform = `translate3d(${-SWIPE_PARALLAX_PX}px, 0, 0)`
  }, [])

  const endSwipe = useCallback((commit) => {
    const root = rootRef.current
    const gesture = swipeRef.current
    if (!root || !gesture) return
    swipeRef.current = null
    suppressClickAtRef.current = performance.now()

    const enter = root.querySelector(":scope > .page-push-enter")
    const ease = "cubic-bezier(0.32, 0.72, 0, 1)"
    const settle = prefersReducedMotion() ? 0 : SWIPE_SETTLE_MS

    if (enter) {
      enter.style.transition = settle ? `transform ${settle}ms ${ease}` : "none"
      enter.style.transform = commit ? "translate3d(100%, 0, 0)" : "translate3d(0, 0, 0)"
    }
    if (gesture.layer) {
      gesture.layer.style.transition = settle ? `transform ${settle}ms ${ease}` : "none"
      gesture.layer.style.transform = commit
        ? "translate3d(0, 0, 0)"
        : `translate3d(${-SWIPE_PARALLAX_PX}px, 0, 0)`
    }
    if (gesture.dim) {
      gesture.dim.style.transition = settle ? `opacity ${settle}ms ease-out` : "none"
      gesture.dim.style.opacity = commit ? "0" : String(SWIPE_DIM)
    }

    root.removeEventListener("touchmove", blockTouchMove)

    window.setTimeout(() => {
      if (commit) {
        // The page is already off-screen; hand over without a second animation.
        instantAtRef.current = performance.now()
        onBack?.()
        // React swaps the active layer on the next commit; drop the snapshot
        // layer right after so it never stays behind the new page.
        window.setTimeout(clearSwipeDom, 0)
      } else {
        clearSwipeDom()
      }
    }, settle)
  }, [blockTouchMove, clearSwipeDom, onBack])

  const handlePointerDown = useCallback((event) => {
    if (!canGoBack) return
    if (event.button != null && event.button > 0) return
    if (event.clientX > SWIPE_EDGE_PX) return
    if (swipeRef.current) return
    const snapshot = snapshotsRef.current.get(pageKey)
    if (!snapshot) return
    swipeRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      active: false,
      snapshot,
      layer: null,
      dim: null,
    }
    const root = rootRef.current
    try {
      root?.setPointerCapture?.(event.pointerId)
    } catch {
      // Pointer capture is a nicety; the gesture still works without it.
    }
    root?.addEventListener("touchmove", blockTouchMove, { passive: false })
  }, [blockTouchMove, canGoBack, pageKey])

  const handlePointerMove = useCallback((event) => {
    const gesture = swipeRef.current
    if (!gesture || event.pointerId !== gesture.id) return
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY

    if (!gesture.active) {
      if (Math.abs(dy) > SWIPE_CANCEL_PX && Math.abs(dy) > Math.abs(dx)) {
        // A vertical scroll, not a back swipe.
        swipeRef.current = null
        rootRef.current?.removeEventListener("touchmove", blockTouchMove)
        return
      }
      if (dx < SWIPE_START_PX || Math.abs(dx) < Math.abs(dy)) return
      gesture.active = true
      rootRef.current?.classList.add("is-swiping")
      mountBackLayer(gesture)
    }

    gesture.dx = Math.max(0, dx)
    applySwipe(gesture.dx)
  }, [applySwipe, blockTouchMove, mountBackLayer])

  const handlePointerEnd = useCallback((event) => {
    const gesture = swipeRef.current
    if (!gesture || event.pointerId !== gesture.id) return
    if (!gesture.active) {
      swipeRef.current = null
      rootRef.current?.removeEventListener("touchmove", blockTouchMove)
      return
    }
    const width = rootRef.current?.clientWidth || window.innerWidth
    endSwipe(gesture.dx > width / 2 && event.type !== "pointercancel")
  }, [blockTouchMove, endSwipe])

  const handleClickCapture = useCallback((event) => {
    if (performance.now() - suppressClickAtRef.current > CLICK_GUARD_MS) return
    // Swallow only the click that closes out the swipe itself.
    suppressClickAtRef.current = 0
    event.preventDefault()
    event.stopPropagation()
  }, [])

  /* ---------- Navigation transitions ---------- */

  const lastNavRef = useRef({ key: pageKey, depth })
  // Key/depth of the layer that is on screen, kept one commit behind the
  // navigation effect so that effect can still see the page it is covering.
  const activeMetaRef = useRef({ key: transition.active.key, depth: transition.active.depth })

  useLayoutEffect(() => {
    // Any in-flight gesture preview belongs to the page being left.
    if (lastNavRef.current.key !== pageKey || lastNavRef.current.depth !== depth) {
      lastNavRef.current = { key: pageKey, depth }
      clearSwipeDom()
      swipeRef.current = null
    }
    // Snapshot the page being covered *before* it is replaced. Animated pushes
    // also snapshot their exit layer below, but instant ones — chiefly the
    // card morph into the movement detail — leave nothing behind, and without
    // this the back swipe on those pages had no previous page to reveal.
    const covered = activeMetaRef.current
    const root = rootRef.current
    if (root && pageKey !== covered.key && depth > 0 && depth >= covered.depth) {
      const layer = root.querySelector(":scope > .page-push-enter")
      if (layer) snapshotsRef.current.set(pageKey, cloneForPreview(layer))
    }
    setTransition((current) => {
      if (current.active.key === pageKey && current.active.depth === depth) return current
      const sameDepth = depth === current.active.depth
      // Depth 0 is the tab strip: switching there is instant. Any other
      // change animates — deeper = push, shallower = pop, and siblings push.
      // An explicit hint wins: a back button between sibling pages still pops.
      // A morph owns both of its directions, so it never slides.
      const hinted = directionHint === "back" || directionHint === "forward"
      // Top-level tabs normally switch instantly, but an explicit hint still
      // animates: going home from a tab is a pop, not a cut.
      const instant = (!hinted && sameDepth && depth === 0) || morph
      const direction = hinted
        ? directionHint
        : !sameDepth && depth < current.active.depth ? "back" : "forward"
      // A completed swipe has already moved the pages; replaying the pop would
      // make the page jump. Treat it like an instant switch.
      const settledBySwipe = performance.now() - instantAtRef.current < 600
      const animate = !instant && !settledBySwipe && !prefersReducedMotion()
      return {
        active: { uid: current.nextUid, key: pageKey, depth, node: children },
        nextUid: current.nextUid + 1,
        direction: animate ? direction : "none",
        // A new navigation discards the old exit layer: the page that was
        // active a moment ago is the one that should animate away now.
        exits: animate ? [{ uid: current.active.uid, node: lastChildrenRef.current }] : [],
      }
    })
  }, [pageKey, depth, directionHint, morph, children, clearSwipeDom])

  // Recorded after the navigation effect above, so that effect always sees
  // the element the old page rendered on the previous frame.
  useLayoutEffect(() => {
    lastChildrenRef.current = children
    activeMetaRef.current = { key: transition.active.key, depth: transition.active.depth }
  })

  // Drop the exit layer once its animation has played out. A new navigation
  // replaces `exits`, which clears this timer before it can fire.
  useEffect(() => {
    if (transition.exits.length === 0) return undefined
    const timer = window.setTimeout(() => {
      setTransition((current) => ({ ...current, direction: "none", exits: [] }))
    }, EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [transition.exits])

  // Keep a static snapshot of the page a forward push covered, so a later back
  // swipe can show it underneath without mounting a second page instance.
  useEffect(() => {
    if (transition.direction !== "forward") return
    const exit = rootRef.current?.querySelector(".page-push-exit")
    if (!exit) return
    const snapshots = snapshotsRef.current
    snapshots.set(transition.active.key, cloneForPreview(exit))
    while (snapshots.size > SNAPSHOT_LIMIT) {
      snapshots.delete(snapshots.keys().next().value)
    }
  }, [transition.direction, transition.active.key, transition.exits])

  useEffect(() => () => {
    snapshotsRef.current.clear()
    clearSwipeDom()
  }, [clearSwipeDom])

  const rootClass = [
    "page-push",
    transition.direction !== "none" ? `is-${transition.direction}` : "",
    className,
  ].filter(Boolean).join(" ")

  const layers = [
    { uid: transition.active.uid, node: activeNode, isActive: true },
    ...transition.exits.map((exit) => ({ uid: exit.uid, node: exit.node, isActive: false })),
  ]

  return (
    <div
      ref={rootRef}
      className={rootClass}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onClickCapture={handleClickCapture}
    >
      {layers.map((layer) => (
        <div
          key={layer.uid}
          className={`page-push-layer ${layer.isActive ? "page-push-enter" : "page-push-exit"}`}
          inert={layer.isActive ? undefined : true}
          aria-hidden={layer.isActive ? undefined : "true"}
        >
          {layer.node}
        </div>
      ))}
    </div>
  )
}
