import type { ReactElement } from "react"

// Components
import { accountRenderers } from "./accountRenderers"
import { friendRenderers } from "./friendRenderers"
import { pkRenderers } from "./pkRenderers"
import { plannerRenderers } from "./plannerRenderers"
import { sessionRenderers } from "./sessionRenderers"
import { workoutRenderers } from "./workoutRenderers"
import type { AppViewProps } from "../../appViewProps"

export const VIEW_RENDERERS: Record<string, (p: AppViewProps) => ReactElement> = {
  ...accountRenderers,
  ...friendRenderers,
  ...pkRenderers,
  ...plannerRenderers,
  ...sessionRenderers,
  ...workoutRenderers,
}

export const viewKeyFor = (p: AppViewProps) => {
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
