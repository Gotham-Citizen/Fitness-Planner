// Hooks
import { type AppView, type CatalogSelection, type GoLogin, type InactiveNudge, type MemeReaction, type OpenPlannerExercises, type SessionSetter, type Setter, type ShowError, type Translate, useExerciseCrud, useHistoryActions, useListExercises, useSessionActions, type ViewSetter, type WorkoutListsSetter } from "../hooks/index"

import type { StreakSnapshot } from "./useSessionUiState"

import type { Exercise, Session, User, WorkoutList } from "../types/index"

/** Everything the app shell hands the write side of the workout flow. */
export type SessionFlowArgs = {
  authenticated: boolean
  user: User | null
  goLogin: GoLogin
  allSessions: Session[]
  setAllSessions: Setter<Session[]>
  setSessionTick: Setter<number>
  workoutLists: WorkoutList[]
  setWorkoutLists: WorkoutListsSetter
  exercises: Exercise[] | null
  setExercises: Setter<Exercise[] | null>
  saveJournalScroll: () => void
  setSelected: (selection: CatalogSelection | null) => void
  selectedExercise: Exercise | null
  setSelectedExercise: Setter<Exercise | null>
  setView: ViewSetter
  setPostFinishGuard: Setter<boolean>
  streakReturnView: AppView
  setStreakSnapshot: Setter<StreakSnapshot>
  setStreakReturnView: Setter<AppView>
  reportPkFinish: () => Promise<unknown>
  showError: ShowError
  translate: Translate
  activeSession: Session | null
  activeSessionList: WorkoutList | null
  setActiveSession: SessionSetter
  setActiveSessionList: Setter<WorkoutList | null>
  setNudgeStarted: Setter<boolean>
  setInactiveNudge: Setter<InactiveNudge | null>
  setFinishAttempted: Setter<boolean>
  enqueueMeme: (reaction: MemeReaction | null | undefined) => void
  flushPendingMutations: () => Promise<unknown>
  hasFailedMutations: () => boolean
  resetMutations: () => void
  pkResultMatchId: string | null
  replaceList: (list: WorkoutList) => void
  saveTarget: Exercise | null
  setSaveTarget: Setter<Exercise | null>
  setEditingListId: Setter<string | null>
  openPlannerExercises: OpenPlannerExercises
}

/**
 * The write side of the workout flow: history navigation, starting/finishing a
 * session, the per-list exercise editor and custom exercise CRUD. Declared in
 * one place because each of them hands callbacks to the next.
 */
export const useSessionFlow = ({
  authenticated,
  user,
  goLogin,
  allSessions,
  setAllSessions,
  setSessionTick,
  workoutLists,
  setWorkoutLists,
  exercises,
  setExercises,
  saveJournalScroll,
  setSelected,
  selectedExercise,
  setSelectedExercise,
  setView,
  setPostFinishGuard,
  streakReturnView,
  setStreakSnapshot,
  setStreakReturnView,
  reportPkFinish,
  showError,
  translate,
  activeSession,
  activeSessionList,
  setActiveSession,
  setActiveSessionList,
  setNudgeStarted,
  setInactiveNudge,
  setFinishAttempted,
  enqueueMeme,
  flushPendingMutations,
  hasFailedMutations,
  resetMutations,
  pkResultMatchId,
  replaceList,
  saveTarget,
  setSaveTarget,
  setEditingListId,
  openPlannerExercises,
}: SessionFlowArgs) => {
  const history = useHistoryActions({
    allSessions,
    setAllSessions,
    setSessionTick,
    workoutLists,
    exercises,
    saveJournalScroll,
    setSelectedExercise,
    setView,
    setPostFinishGuard,
    streakReturnView,
    setStreakSnapshot,
    setStreakReturnView,
    reportPkFinish,
    showError,
    translate,
  })

  const session = useSessionActions({
    authenticated,
    goLogin,
    user,
    workoutLists,
    exercises,
    activeSession,
    activeSessionList,
    setActiveSession,
    setActiveSessionList,
    setView,
    allSessions,
    setAllSessions,
    setSessionTick,
    setNudgeStarted,
    setInactiveNudge,
    setFinishAttempted,
    setPostFinishGuard,
    enqueueMeme,
    showError,
    translate,
    flushPendingMutations,
    hasFailedMutations,
    resetMutations,
    setStreakSnapshot,
    setStreakReturnView,
    pkResultMatchId,
  })

  const listActions = useListExercises({
    authenticated,
    goLogin,
    workoutLists,
    setWorkoutLists,
    replaceList,
    saveTarget,
    setSaveTarget,
    selectedExercise,
    setSelectedExercise,
    showError,
    translate,
    setView,
    setEditingListId,
    openPlannerExercises,
  })

  const exerciseCrud = useExerciseCrud({
    authenticated,
    setExercises,
    workoutLists,
    setWorkoutLists,
    addExerciseToList: listActions.handleAddExerciseToList,
    goLogin,
    openPlannerExercises,
    setSelected,
    setSelectedExercise,
  })

  return { history, session, listActions, exerciseCrud }
}
