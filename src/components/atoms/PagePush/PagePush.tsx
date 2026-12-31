// React
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

import { cloneForPreview, SNAPSHOT_LIMIT } from "./pagePushModel"
import { usePageSwipeBack } from "./usePageSwipeBack"

import { prefersReducedMotion } from "../../../utils/motion"

// Styles
import "./PagePush.css"

/* Must stay in sync with the animation duration in PagePush.css. */
const EXIT_MS = 350

/** A page layer: stable identity, the key/depth it belongs to, and its element. */
type PageLayer = {
  uid: number
  key: string
  depth: number
  node: ReactNode
}

/** The previous page, kept mounted only while its exit animation plays. */
type ExitLayer = { uid: number; node: ReactNode }

type Transition = {
  active: PageLayer
  nextUid: number
  direction: "none" | "forward" | "back"
  exits: ExitLayer[]
}

type PagePushProps = {
  pageKey: string
  depth: number
  directionHint?: "forward" | "back" | null
  canGoBack?: boolean
  onBack?: (() => void) | null
  morph?: boolean
  children: ReactNode
  className?: string
}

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
}: PagePushProps) => {
  const [transition, setTransition] = useState<Transition>(() => ({
    active: { uid: 0, key: pageKey, depth, node: children },
    nextUid: 1,
    direction: "none",
    exits: [],
  }))
  // The element the page rendered last; the exit layer shows exactly that.
  const lastChildrenRef = useRef<ReactNode>(children)

  const isCurrent = pageKey === transition.active.key && depth === transition.active.depth
  // While the new props are pending, keep rendering the old page so its
  // instance is not torn down before the transition is prepared.
  const activeNode = isCurrent ? children : transition.active.node

  const rootRef = useRef<HTMLDivElement | null>(null)
  // pageKey -> detached clone of the page that was covered when that page was
  // pushed in. Used as the preview shown behind a back swipe.
  const snapshotsRef = useRef(new Map<string, Element>())
  // Timestamp of a swipe that has already animated its own "back" movement, so
  // the navigation it triggers must not play the pop animation again.
  const instantAtRef = useRef(0)

  const {
    clearSwipeDom,
    cancelSwipe,
    handlePointerDown,
    handlePointerMove,
    handlePointerEnd,
    handleClickCapture,
  } = usePageSwipeBack({ rootRef, pageKey, canGoBack, onBack, snapshotsRef, instantAtRef })

  /* ---------- Navigation transitions ---------- */

  const lastNavRef = useRef<{ key: string; depth: number }>({ key: pageKey, depth })
  // Key/depth of the layer that is on screen, kept one commit behind the
  // navigation effect so that effect can still see the page it is covering.
  const activeMetaRef = useRef<{ key: string; depth: number }>({
    key: transition.active.key,
    depth: transition.active.depth,
  })

  useLayoutEffect(() => {
    // Any in-flight gesture preview belongs to the page being left.
    if (lastNavRef.current.key !== pageKey || lastNavRef.current.depth !== depth) {
      lastNavRef.current = { key: pageKey, depth }
      clearSwipeDom()
      cancelSwipe()
    }
    // Snapshot the page being covered *before* it is replaced. Animated pushes
    // also snapshot their exit layer below, but instant ones — chiefly the
    // card morph into the movement detail — leave nothing behind, and without
    // this the back swipe on those pages had no previous page to reveal.
    const covered = activeMetaRef.current
    const root = rootRef.current
    if (root && pageKey !== covered.key && depth > 0 && depth >= covered.depth) {
      const layer = root.querySelector<HTMLElement>(":scope > .page-push-enter")!
      snapshotsRef.current.set(pageKey, cloneForPreview(layer))
    }
    // Read the old node now: the state updater may run after the effect below
    // has already recorded the new children.
    const previousNode = lastChildrenRef.current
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
        exits: animate ? [{ uid: current.active.uid, node: previousNode }] : [],
      }
    })
  }, [pageKey, depth, directionHint, morph, children, clearSwipeDom, cancelSwipe])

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
    const exit = rootRef.current!.querySelector<HTMLElement>(".page-push-exit")!
    const snapshots = snapshotsRef.current
    snapshots.set(transition.active.key, cloneForPreview(exit))
    while (snapshots.size > SNAPSHOT_LIMIT) {
      snapshots.delete(snapshots.keys().next().value as string)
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
