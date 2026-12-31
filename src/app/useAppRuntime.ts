// Hooks
import { type AppView, type Setter, type ShowError, type ShowToast, type Translate, useAccountActions } from "../hooks/index";

// Modules
import { useAppNavigation } from "./useAppNavigation"
import { useAppUiState } from "./useAppUiState"
import { useCatalog } from "./useCatalog"
import { useSessionUiState } from "./useSessionUiState"
import { useSocialData } from "./useSocialData"
import { useSocialState } from "./useSocialState"
import { useWorkoutData } from "./useWorkoutData"

// Utils
import { logout } from "../lib/index"
import { clearStoredLanguage } from "../utils/index"

import type { User } from "../types/index"

/** The session-level state and callbacks the runtime is built from. */
export type AppRuntimeArgs = {
  t: Translate
  i18n: { language: string }
  user: User | null
  setUser: Setter<User | null>
  authenticated: boolean
  authLoaded: boolean
  showError: ShowError
  showToast: ShowToast
  clearMeme: () => void
}

/**
 * Everything the shell needs before a flow can run: UI state, the catalog, the
 * workout data hooks, navigation helpers, the social read models and the
 * account actions. Hook order matches the original App so every effect keeps
 * its place in the commit.
 */
export const useAppRuntime = ({
  t,
  i18n,
  user,
  setUser,
  authenticated,
  authLoaded,
  showError,
  showToast,
  clearMeme,
}: AppRuntimeArgs) => {
  // State
  const ui = useAppUiState({ authenticated })
  const sessionUi = useSessionUiState()
  const socialState = useSocialState()
  const {
    view,
    setView,
    authMode,
    setAuthMode,
    setAuthGateTab,
    setNavDirection,
    setPlannerTab,
    setFocusSearchOnNextPlanner,
    friendInviteCode,
    setFriendInviteCode,
  } = ui

  // Actions — navigation helpers are plain closures shared with feature hooks.
  const openPlannerExercises = () => {
    setPlannerTab("exercises")
    setView("planner")
  }

  const catalog = useCatalog({
    authenticated,
    language: i18n.language,
    showError,
    translate: t,
    openPlannerExercises,
  })

  const goLogin = (tab: AppView | null = null) => {
    // Already on the auth gate: keep the current form (and any signup progress)
    // instead of resetting it to the login page.
    if (view !== "auth") setAuthMode("login")
    catalog.setSelectedExercise(null)
    setAuthGateTab(tab)
    setView("auth")
  }

  const workout = useWorkoutData({
    authenticated,
    authLoaded,
    user,
    view,
    language: i18n.language,
    exercises: catalog.exercises,
    hierarchy: catalog.hierarchy,
    viewedTargets: catalog.viewedTargets,
    showError,
    translate: t,
    goLogin,
    saveTarget: sessionUi.saveTarget,
    journalFilterListId: ui.journalFilterListId,
    finishAttempted: sessionUi.finishAttempted,
    activeSession: sessionUi.activeSession,
    recentRequested: sessionUi.recentRequested,
    setUser,
    setActiveSession: sessionUi.setActiveSession,
    setJournalFilterListId: ui.setJournalFilterListId,
  })

  const nav = useAppNavigation({
    view,
    authenticated,
    openPlannerExercises,
    goLogin,
    setView,
    setNavDirection,
    setFocusSearchOnNextPlanner,
    setFriendInviteCode,
    setSelectedExercise: catalog.setSelectedExercise,
    setSearchQuery: catalog.setSearchQuery,
  })

  const socialData = useSocialData({
    authenticated,
    view,
    friendInviteCode,
    user,
    showError,
    showToast,
    translate: t,
    activeMatchId: socialState.pkMatchId,
  })

  const handleLogout = () => {
    // Server-side revocation makes the session unusable even if the cookie
    // was stolen. Local UI state is cleared regardless of the network result.
    logout().catch(() => {})
    setUser(null)
    clearMeme()
    workout.sessionData.setInactiveNudge(null)
    workout.sessionData.resetNudge()
    sessionUi.setPostFinishGuard(false)
    // Drop the cached account language so the guest UI follows the browser.
    clearStoredLanguage()
    sessionUi.setFinishAttempted(false)
    workout.lists.setWorkoutLists([])
    workout.sessionData.setAllSessions([])
    workout.lists.setEditingListId(null)
    catalog.setExercises(null)
    sessionUi.setActiveSession(null)
    sessionUi.setActiveSessionList(null)
    workout.mutations.resetMutations()
    workout.weighIns.setWeighIns(null)
    socialData.friends.clearFriends()
    setFriendInviteCode(null)
    setView("home")
    catalog.setSearchQuery("")
  }

  const account = useAccountActions({
    setUser,
    exercises: catalog.exercises,
    language: i18n.language,
    setView,
    setSelectedExercise: catalog.setSelectedExercise,
    listsGenerationRef: workout.lists.listsGenerationRef,
    setWorkoutLists: workout.lists.setWorkoutLists,
    showError,
    translate: t,
    backfillWeighInHistory: workout.weighIns.backfillWeighInHistory,
    handleLogout,
    authMode,
    setAuthMode,
  })

  return {
    ui,
    sessionUi,
    socialState,
    catalog,
    workout,
    nav,
    goLogin,
    openPlannerExercises,
    socialData,
    account,
    handleLogout,
    authMode,
  }
}
