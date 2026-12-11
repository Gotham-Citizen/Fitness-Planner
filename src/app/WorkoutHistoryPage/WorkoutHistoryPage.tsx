import type { ReactNode } from "react"

import { WorkoutHistoryView } from "../../components/organisms/index"
import { JournalTemplate } from "../../components/templates/index"

import type { Exercise } from "../../types/exercise"
import type { Session, WorkoutList } from "../../types/workout"

/** What the shell hands the all-sessions history page. */
export type WorkoutHistoryPageProps = {
  banner: ReactNode
  list: WorkoutList | null
  title: string
  sessions: Session[]
  exercises: Exercise[]
  onBack: () => void
  onOpenSummary: (session: Session) => void
  onDeleteSession: (sessionId: string) => Promise<void>
}

/**
 * All-sessions workout history page (opened from the Journal). Thin
 * composition: journal layout, one card per completed session across every
 * workout list, newest first, with the workout name on each card.
 */
export const WorkoutHistoryPage = ({
  banner,
  list,
  title,
  sessions,
  exercises,
  onBack,
  onOpenSummary,
  onDeleteSession,
}: WorkoutHistoryPageProps) => {
  return (
    <JournalTemplate
      banner={banner}
      pageTitle={title}
      journal={(
        <WorkoutHistoryView
          list={list}
          title={title}
          sessions={sessions}
          exercises={exercises}
          showListNames
          onBack={onBack}
          onOpenSummary={onOpenSummary}
          onDeleteSession={onDeleteSession}
        />
      )}
    />
  )
}