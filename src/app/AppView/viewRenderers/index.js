// Components
import { accountRenderers } from "./accountRenderers.jsx"
import { plannerRenderers } from "./plannerRenderers.jsx"
import { sessionRenderers } from "./sessionRenderers.jsx"
import { workoutRenderers } from "./workoutRenderers.jsx"

export const VIEW_RENDERERS = {
  ...accountRenderers,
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
  if (key === "structural-balance") return "balance"
  return Object.hasOwn(VIEW_RENDERERS, key) ? key : "planner"
}
