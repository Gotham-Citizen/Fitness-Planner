import type { ReactNode } from "react"

import { WorkoutSummaryView } from "../../components/organisms/index"
import { PlannerTemplate } from "../../components/templates/index"

import type { Session, WeightUnit, WorkoutList } from "../../types/workout"

/** Which summary a page render is: the just-finished one, or an old session. */
export type SummaryMode = "finish" | "history"

/** What the shell hands the summary page. */
export type SummaryPageProps = {
  banner: ReactNode
  pageTitle: string
  list: WorkoutList | null
  session: Session | null
  mode?: SummaryMode
  heroTitle?: string | null
  previousSessions: Session[]
  gender: string | null
  weightUnit: WeightUnit
  bodyweightKg: number | null
  onDone?: (() => void) | null
  onBack?: (() => void) | null
}

/**
 * Summary page: covers both `summary` and `history-summary` modes.
 * Thin composition.
 */
export const SummaryPage = ({
  banner,
  pageTitle,
  list,
  session,
  mode = "finish",
  heroTitle = null,
  previousSessions,
  gender,
  weightUnit,
  bodyweightKg,
  // Both actions are mode-specific: a finish summary has "done", a history
  // summary has "back".
  onDone = null,
  onBack = null,
}: SummaryPageProps) => {
  return (
    <PlannerTemplate
      banner={banner}
      pageTitle={pageTitle}
      main={(
        <WorkoutSummaryView
          list={list}
          session={session}
          mode={mode}
          heroTitle={heroTitle}
          weightUnit={weightUnit}
          bodyweightKg={bodyweightKg}
          onDone={onDone}
          onBack={onBack}
          previousSessions={previousSessions}
          gender={gender}
        />
      )}
    />
  )
}
