import { morphIsPending } from "../lib/morph"

/**
 * Page depth decides the transition between two screens:
 *   - deeper  → push (new page slides in over the old one)
 *   - higher  → pop  (the old page slides back out)
 *   - equal   → instant only on the tab strip (depth 0: top-level tabs,
 *                meme page, auth gate); sibling sub-pages push forward
 *
 * Depth 0 is a top-level tab, 1 is a sub-page, 2 is a sub-page of a sub-page.
 * The exercise detail is a drill-down from wherever it was opened, so it
 * takes the current view's depth + 1.
 */
export const PAGE_DEPTH: Readonly<Record<string, number>> = Object.freeze({
  // Top-level tabs (and the auth screen, which replaces them instantly).
  home: 0,
  planner: 0,
  workouts: 0,
  journal: 0,
  balance: 0,
  auth: 0,

  // First-level pages.
  account: 1,
  friends: 1,
  "pk-history": 2,
  session: 1,
  streak: 1,
  history: 1,
  "workout-history": 1,
  "personal-records": 1,
  "plan-schedule": 1,
  "timer-alerts": 1,

  // Second-level pages.
  "add-friend": 2,
  pk: 2,
  "pk-result": 2,
  summary: 2,
  "history-summary": 2,
  questionnaire: 2,
})

const BASE_DEPTH = 0

/** Key + depth for the screen currently rendered. */
export type PageTransition = {
  /** Identifies the page for the transition; a different exercise is another page. */
  key: string
  depth: number
  /** One-shot hint from an explicit back action. */
  direction: "back" | null
  /** True while a card is morphing into (or out of) the exercise detail. */
  morph?: boolean
}

type PageTransitionInput = {
  view: string | null
  selectedExercise?: { id?: string | number | null } | null
  showAuthGate?: boolean
  direction?: "back" | null
}

const depthOf = (view: string | null | undefined) =>
  (view ? PAGE_DEPTH[view] ?? BASE_DEPTH : BASE_DEPTH)

/**
 * Key + depth for the screen currently rendered. The key identifies the page
 * for the transition; a different exercise is a different page.
 */
export const pageTransitionFor = ({
  view,
  selectedExercise,
  showAuthGate = false,
  direction = null,
}: PageTransitionInput): PageTransition => {
  if (showAuthGate) {
    return { key: "auth", depth: PAGE_DEPTH.auth, direction }
  }

  // A card asked to morph into the detail, or the detail is shrinking back
  // into its card: PagePush stays instant so the page slide and the shared
  // element never run at the same time.
  const morph = morphIsPending()

  if (selectedExercise?.id != null) {
    return {
      key: `exercise:${selectedExercise.id}`,
      depth: depthOf(view) + 1,
      direction,
      morph,
    }
  }

  const key = view || "home"
  return { key, depth: PAGE_DEPTH[key] ?? BASE_DEPTH, direction, morph }
}
