import type { ReactNode } from "react"

import { WorkoutHistoryView } from "../../components/organisms/index"
import { PlannerTemplate } from "../../components/templates/index"

import type { Session, WorkoutList } from "../../types/workout"

/** What the shell hands one list's history page. */
export type HistoryPageProps = {
  banner: ReactNode
  pageTitle: string
  list: WorkoutList | null
  sessions: Session[]
  onBack: () => void
  onOpenSummary: (session: Session) => void
  onDeleteSession: (sessionId: string) => Promise<void>
  onClearAll: () => void
}

/**
 * Per-workout session history page. Thin composition.
 */
export const HistoryPage = ({
  banner,
  pageTitle,
  list,
  sessions,
  onBack,
  onOpenSummary,
  onDeleteSession,
  onClearAll,
}: HistoryPageProps) => {
  return (
    <PlannerTemplate
      banner={banner}
      pageTitle={pageTitle}
      main={(
        <WorkoutHistoryView
          list={list}
          sessions={sessions}
          onBack={onBack}
          onOpenSummary={onOpenSummary}
          onDeleteSession={onDeleteSession}
          onClearAll={onClearAll}
        />
      )}
    />
  )
}
