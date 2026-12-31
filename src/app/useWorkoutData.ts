// Hooks
import { type AppView, type GoLogin, type SessionSetter, type Setter, type ShowError, type Translate, useJournalScroll, useSessionData, useSessionMutations, useWeighIns, useWorkoutLists } from "../hooks/index";

import type { HierarchyCategory, ViewedTarget } from "../lib/index"

import type { Exercise, Session, User } from "../types/index"

/** Everything the workout data hooks read from the shell. */
export type WorkoutDataArgs = {
  authenticated: boolean
  authLoaded: boolean
  user: User | null
  view: AppView
  language: string
  exercises: Exercise[] | null
  hierarchy: HierarchyCategory[]
  viewedTargets: ViewedTarget[]
  showError: ShowError
  translate: Translate
  goLogin: GoLogin
  saveTarget: Exercise | null
  journalFilterListId: string
  finishAttempted: boolean
  activeSession: Session | null
  recentRequested: boolean
  setUser: Setter<User | null>
  setActiveSession: SessionSetter
  setJournalFilterListId: Setter<string>
}

/**
 * Workout lists, serialized session writes and the read models they feed
 * (session cache, recovery, weigh-ins, journal scroll). Called in the original
 * hook order so every effect keeps its place in the commit.
 */
export const useWorkoutData = ({
  authenticated,
  authLoaded,
  user,
  view,
  language,
  exercises,
  hierarchy,
  viewedTargets,
  showError,
  translate,
  goLogin,
  saveTarget,
  journalFilterListId,
  finishAttempted,
  activeSession,
  recentRequested,
  setUser,
  setActiveSession,
  setJournalFilterListId,
}: WorkoutDataArgs) => {
  const lists = useWorkoutLists({
    authenticated,
    exercises,
    goLogin,
    saveTarget,
    showError,
    translate,
    language,
    setJournalFilterListId,
  })

  // Session writes are serialized here so stale responses cannot overwrite
  // newer edits, and failures block Finish.
  const mutations = useSessionMutations({
    activeSession,
    setActiveSession,
    showError,
    translate,
    effortScale: user?.effortScale,
  })

  const sessionData = useSessionData({
    authenticated,
    authLoaded,
    view,
    user,
    exercises,
    workoutLists: lists.workoutLists,
    hierarchy,
    viewedTargets,
    journalFilterListId,
    finishAttempted,
    activeSession,
    recentRequested,
  })

  const weighIns = useWeighIns({ authenticated, view, setUser, showError, translate })

  const journalScroll = useJournalScroll({
    view,
    journalLoading: sessionData.journalLoading,
    weighIns: weighIns.weighIns,
  })

  return { lists, mutations, sessionData, weighIns, journalScroll }
}
