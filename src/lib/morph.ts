// Shared-element morph between a tapped movement card and the movement detail
// header. The View Transitions API does the geometry; this module marks the
// source element, remembers which card the detail came from (so closing it is
// the same morph, reversed), and keeps the page transition out of the way for
// that one navigation.

import { flushSync } from "react-dom"

/* Keep in sync with the group animation duration in MovementDetail.css. */
export const MORPH_DURATION_MS = 720

// A mark is only trusted for the navigation that follows it; stale marks fall
// back to the normal page transition.
const PENDING_WINDOW_MS = 1500

const canMorph = () => (
  typeof document !== "undefined"
  && typeof document.startViewTransition === "function"
  // A hidden document aborts the transition and logs an exception; fall back
  // to the normal page transition instead.
  && document.visibilityState === "visible"
  && typeof window !== "undefined"
  && typeof window.matchMedia === "function"
  && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
)

/*
 * A morph can be tapped again before its 720ms has played out (open, back, open
 * in quick succession). A view transition started while another is running
 * snapshots a half-built state and silently loses the shared names, so the
 * previous one is skipped first.
 */
/** The slice of a ViewTransition this module uses (not in every TS DOM lib). */
type MorphTransition = { finished: Promise<unknown>; skipTransition: () => void }

let activeTransition: MorphTransition | null = null

const trackTransition = (transition: MorphTransition): MorphTransition => {
  activeTransition = transition
  const release = () => { if (activeTransition === transition) activeTransition = null }
  transition.finished.then(release, release)
  return transition
}

const skipActiveTransition = () => {
  const transition = activeTransition
  activeTransition = null
  if (!transition) return
  try {
    transition.skipTransition()
  } catch {
    // Already finished or skipped.
  }
}

let pendingAt = 0
// The card that opened the detail lives under this id. Closing the detail puts
// the same names back on that card, so both directions run one morph.
let sourceId: string | null = null
// Viewport top of the tapped card, used to put the list back underneath it.
let sourceTop: number | null = null

/*
 * A name only belongs to the one transition it was set for. Names left on cards
 * that stay mounted (the list after a return morph) collide with the new tap's
 * names, and Chrome aborts the whole snapshot with "Unexpected duplicate
 * view-transition-name" — the intermittent tap that just cuts to the detail.
 * Every element we name is tracked here so it can be cleared again.
 */
const tagged = new Set<HTMLElement>()

const untagAll = (): void => {
  for (const el of tagged) el.style.viewTransitionName = ""
  tagged.clear()
}

const tag = (el: HTMLElement | null | undefined, name: string): void => {
  if (!el) return
  el.style.viewTransitionName = name
  tagged.add(el)
}

/**
 * The two names the morph shares: the card's name and its gif. The card shell
 * deliberately stays unnamed: a named ancestor is snapshotted as a whole —
 * including the named children inside it — so it would paint a scaled second
 * copy of the title (and the gif) next to the real morph.
 */
const tagSource = (cardEl: HTMLElement): void => {
  tag(cardEl.querySelector<HTMLElement>(".movement-card-name"), "movement-title")
  // The gif travels on its own, so the growing header does not cross-fade two
  // copies of it. Only a card that actually shows a frame gets the name.
  const mediaEl = cardEl.querySelector<HTMLElement>(".movement-card-media")
  if (mediaEl?.querySelector("img, canvas")) tag(mediaEl, "movement-gif")
}

/** Tags the tapped card, and its name, as the morph source. */
export const markMorphSource = (cardEl: HTMLElement | null | undefined): void => {
  if (!cardEl || !canMorph()) return
  // Drop names from an earlier morph before handing them to this card.
  untagAll()
  tagSource(cardEl)
  sourceId = cardEl.getAttribute("data-movement-id")
  sourceTop = cardEl.getBoundingClientRect().top
  pendingAt = performance.now()
}

/** Forgets the return destination (the detail was opened without a card). */
export const forgetMorphSource = () => {
  sourceId = null
  sourceTop = null
  untagAll()
}

export const morphIsPending = () => pendingAt !== 0
  && typeof performance !== "undefined"
  && performance.now() - pendingAt < PENDING_WINDOW_MS

/** True once, for the detail page mounting straight out of a morph. */
export const consumeMorph = () => {
  const pending = morphIsPending()
  pendingAt = 0
  return pending
}

/**
 * Runs a state change inside a view transition when one is possible. `after`
 * runs once the new DOM is in place and before the browser takes its snapshot,
 * which is where the returning card is marked.
 */
export const runMorphUpdate = (update: () => void, after?: () => void) => {
  if (!morphIsPending() || !canMorph()) {
    update()
    after?.()
    return null
  }
  try {
    skipActiveTransition()
    const transition = trackTransition(document.startViewTransition(() => {
      flushSync(update)
      after?.()
    }))
    transition.finished.then(untagAll, untagAll)
    return transition
  } catch {
    untagAll()
    update()
    after?.()
    return null
  }
}

/**
 * Marks the card the detail grew out of. The list remounts on the way back, so
 * the card is only in the DOM after the update; `scrollTop` is corrected in the
 * same tick so its captured rect is the one the detail shrinks into.
 */
const restoreSourceCard = (id: string, top: number | null): boolean => {
  const cards = document.querySelectorAll<HTMLElement>(".movement-card")
  // The list re-enters with its staggered rise; capture it at rest instead so
  // the page behind the shrinking detail is not an empty one.
  cards.forEach((cardEl) => { cardEl.style.animation = "none" })
  let target: HTMLElement | null = null
  for (const cardEl of cards) {
    if (cardEl.getAttribute("data-movement-id") === String(id)) {
      target = cardEl
      break
    }
  }
  if (!target) return false
  untagAll()
  const scroller = document.querySelector<HTMLElement>(".app-main")
  if (scroller && top != null) {
    const delta = target.getBoundingClientRect().top - top
    if (Math.abs(delta) >= 1) scroller.scrollTop += delta
  }
  tagSource(target)
  return true
}

/**
 * Closes the detail back into the card it came from. Without a remembered
 * card (opened mid-workout, reduced motion, no View Transitions) it is the
 * plain state change, and PagePush pops as usual.
 */
/**
 * True while a back swipe has slid the current page off-screen. Snapshotting it
 * there would make the morph fly in from outside the viewport, so the swipe's
 * own page change replaces the morph.
 */
const pageIsOffscreen = () => {
  const layer = document.querySelector<HTMLElement>(".page-push-enter")
  return Boolean(layer && layer.style.transform)
}

export const runReturnMorph = (update: () => void): MorphTransition | null => {
  const id = sourceId
  const top = sourceTop
  sourceId = null
  sourceTop = null
  if (id == null || !canMorph() || pageIsOffscreen()) {
    update()
    return null
  }
  const startedAt = performance.now()
  pendingAt = startedAt
  const settle = () => {
    if (pendingAt === startedAt) pendingAt = 0
  }
  let transition: MorphTransition
  try {
    skipActiveTransition()
    transition = trackTransition(document.startViewTransition(() => {
      flushSync(update)
      restoreSourceCard(id, top)
      // PagePush reads the mark while committing (above), so the window closes
      // with the snapshot instead of leaking into the next navigation.
      settle()
    }))
  } catch {
    settle()
    update()
    return null
  }
  transition.finished.then(() => { settle(); untagAll() }, () => { settle(); untagAll() })
  return transition
}
