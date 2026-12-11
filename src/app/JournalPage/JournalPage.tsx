import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

import { BodyweightCard, EffortCard, WorkoutJournalView } from "../../components/organisms/index"
import { JournalTemplate } from "../../components/templates/index"

import type { Exercise } from "../../types/exercise"
import type { User } from "../../types/user"
import type { EffortScaleMode, Session, WeighIn, WeightUnit, WorkoutList } from "../../types/workout"

/** What the shell hands the journal page. */
export type JournalPageProps = {
  banner: ReactNode
  sessions: Session[]
  exerciseTotal: number
  workoutLists: WorkoutList[]
  exercises: Exercise[]
  filterListId: string
  onFilterChange: (listId: string) => void
  selectedDateKey: string | null
  onSelectDate: (dateKey: string | null) => void
  onOpenSession: (session: Session) => void
  onOpenHistory: () => void
  onOpenPersonalRecords: () => void
  onOpenStreak: () => void
  loading: boolean
  weighIns: WeighIn[] | null
  weightUnit: WeightUnit
  user: User | null
  weighInsLoading: boolean
  savingWeighIn: boolean
  effortScale: EffortScaleMode
  onLogWeighIn: (entry: { weight: number; unit: WeightUnit; loggedAt?: string }) => Promise<unknown>
  onDeleteWeighIn: (id: string) => Promise<unknown>
  onSetGoal: (targetWeight: number | null) => Promise<unknown>
}

/**
 * Journal page: calendar view + bodyweight/effort cards. Thin composition.
 */
export const JournalPage = ({
  banner,
  sessions,
  exerciseTotal,
  workoutLists,
  exercises,
  filterListId,
  onFilterChange,
  selectedDateKey,
  onSelectDate,
  onOpenSession,
  onOpenHistory,
  // 👇 new: opens the full personal-records page
  onOpenPersonalRecords,
  onOpenStreak,
  loading,
  weighIns,
  weightUnit,
  user,
  weighInsLoading,
  savingWeighIn,
  effortScale,
  onLogWeighIn,
  onDeleteWeighIn,
  onSetGoal,
}: JournalPageProps) => {
  const { t } = useTranslation()

  return (
    <JournalTemplate
      banner={banner}
      pageTitle={t("journal.title")}
      journal={(
        <WorkoutJournalView
          sessions={sessions}
          exerciseTotal={exerciseTotal}
          workoutLists={workoutLists}
          exercises={exercises}
          filterListId={filterListId}
          onFilterChange={onFilterChange}
          selectedDateKey={selectedDateKey}
          onSelectDate={onSelectDate}
          onOpenSession={onOpenSession}
          onOpenHistory={onOpenHistory}
          onOpenPersonalRecords={onOpenPersonalRecords}   // 👈 pass through
          onOpenStreak={onOpenStreak}
          loading={loading}
          weighIns={weighIns}
          weightUnit={weightUnit}
        />
      )}
      cards={(
        <div className="journal-cards">
          <BodyweightCard
            user={user}
            weighIns={weighIns}
            loading={weighInsLoading}
            onLogWeighIn={onLogWeighIn}
            onDeleteWeighIn={onDeleteWeighIn}
            onSetGoal={onSetGoal}
            saving={savingWeighIn}
          />
          <EffortCard sessions={sessions} effortScale={effortScale} />
        </div>
      )}
    />
  )
}