// Components
import { accountRenderers } from "./accountRenderers.jsx"
import { friendRenderers } from "./friendRenderers.jsx"
import { pkRenderers } from "./pkRenderers.jsx"
import { plannerRenderers } from "./plannerRenderers.jsx"
import { sessionRenderers } from "./sessionRenderers.jsx"
import { workoutRenderers } from "./workoutRenderers.jsx"

export const VIEW_RENDERERS = {
  ...accountRenderers,
  ...friendRenderers,
  ...pkRenderers,
  ...plannerRenderers,
  ...sessionRenderers,
  ...workoutRenderers,
}

export const viewKeyFor = (p) => {
  const key = p.view
  if (key === "session" && !(p.activeSession && p.activeSessionList)) return "planner"
  if (key === "summary" && !(p.summarySession && p.summaryList)) return "planner"
  if (key === "history" && !p.historyList) return "planner"
  if (key === "history-summary" && !(p.historySummarySession && (p.historySummaryList || p.historyList))) return "planner"
  if (key === "pk" && !p.pkMatchId) return "friends"
  if (key === "pk-result" && !p.pkResultMatchId) return "workouts"
  if (key === "structural-balance") return "balance"
  return Object.hasOwn(VIEW_RENDERERS, key) ? key : "planner"
}
