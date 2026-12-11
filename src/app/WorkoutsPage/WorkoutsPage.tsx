import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

import { useScrollMemory } from "../../hooks/index"
import type { CreateConflict, CreateListResult } from "../../hooks/useWorkoutLists"

import { RecoveryPanel, WorkoutListsView } from "../../components/organisms/index"
import { WorkoutsTemplate } from "../../components/templates/index"

import type { computeRecovery } from "../../lib/recovery"

import type { Exercise } from "../../types/exercise"
import type { WorkoutList } from "../../types/workout"

/** What the shell hands the My Workouts page. */
export type WorkoutsPageProps = {
  banner: ReactNode
  workoutLists: WorkoutList[]
  recovery: ReturnType<typeof computeRecovery>
  recoveryLoading: boolean
  startingSession: boolean
  onOpenExercise: (exercise: Exercise) => void
  /** May resolve with a legacy id string or a status object. */
  onCreateList: (name: string) => Promise<CreateListResult | string | null>
  onRenameList: (id: string, name: string) => Promise<WorkoutList | CreateConflict | null | undefined>
  onEditWorkout: (list: WorkoutList) => void
  onAddExercises: (list: { id: string; name?: string | null }) => void
  onStartSession: (list: WorkoutList) => void
  onHistory: (list: WorkoutList) => void
  onSelectMuscle: (category: string, target: string) => void
  showGoalsPrompt: boolean
  onOpenQuestionnaire: () => void
  onOpenPresets: () => void
}

/**
 * My Workouts page: lists main + recovery sidebar. Thin composition.
 */
export const WorkoutsPage = ({
  banner,
  workoutLists,
  recovery,
  recoveryLoading,
  startingSession,
  onOpenExercise,
  onCreateList,
  onRenameList,
  onEditWorkout,
  onAddExercises,
  onStartSession,
  onHistory,
  onSelectMuscle,
  showGoalsPrompt,
  onOpenQuestionnaire,
  onOpenPresets,
}: WorkoutsPageProps) => {
  const { t } = useTranslation()

  // Opening a movement detail from a workout card unmounts this page;
  // restore the ".app-main" scroll offset on return (see useScrollMemory).
  useScrollMemory("workouts")

  return (
    <WorkoutsTemplate
      banner={banner}
      pageTitle={t("lists.title")}
      main={(
        <WorkoutListsView
          workoutLists={workoutLists}
          onOpenExercise={onOpenExercise}
          onCreateList={onCreateList}
          onRenameList={onRenameList}
          onEditWorkout={onEditWorkout}
          onAddExercises={onAddExercises}
          onStartSession={onStartSession}
          onHistory={onHistory}
          startingSession={startingSession}
          showGoalsPrompt={showGoalsPrompt}
          onOpenQuestionnaire={onOpenQuestionnaire}
          onOpenPresets={onOpenPresets}
        />
      )}
      sidebar={(
        <RecoveryPanel recovery={recovery} loading={recoveryLoading} onSelectMuscle={onSelectMuscle} />
      )}
    />
  )
}
