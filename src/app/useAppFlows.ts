// React
import { useCallback, useMemo } from "react"

// Hooks
import { useLeaveGuard } from "../hooks/index"
import type { ShowError, ShowToast, Translate } from "../hooks/types"
import type { MemeReaction } from "../hooks/useMemeQueue"

import { PROTECTED_VIEWS } from "./appViews"
import { useAppRouting } from "./useAppRouting"
import type { useAppRuntime } from "./useAppRuntime"
import { useGuardedNavigation } from "./useGuardedNavigation"
import { usePkFlow } from "./usePkFlow"
import { useSessionFlow } from "./useSessionFlow"
import { useSocialFlow } from "./useSocialFlow"

// Utils
import { finishPkMatch } from "../lib/index"
import { buildQuitReaction } from "../lib/memes"

import type { User } from "../types/user"

/** The runtime plus the session-level bits the flows need. */
export type AppFlowsArgs = {
  runtime: ReturnType<typeof useAppRuntime>
  t: Translate
  user: User | null
  authenticated: boolean
  memeReaction: MemeReaction | null
  enqueueMeme: (reaction: MemeReaction | null | undefined) => void
  clearMeme: () => void
  showError: ShowError
  showToast: ShowToast
}

/**
 * The write flows and everything derived from them: session logging, PK,
 * friends/throws, the leave guard, the guarded navigation wrappers, routing
 * and the quit reaction. Depends on the runtime and rebuilds goHome because
 * that one needs the list-editor setters created here.
 */
export const useAppFlows = ({
  runtime,
  t,
  user,
  authenticated,
  memeReaction,
  enqueueMeme,
  clearMeme,
  showError,
  showToast,
}: AppFlowsArgs) => {
  const { ui, sessionUi, socialState, catalog, workout, nav, goLogin, openPlannerExercises, socialData, account } = runtime
  const { setView, setFriendInviteCode, setNavDirection, setPlannerTab } = ui

  const reportPkFinish = useCallback(async () => {
    if (!socialState.pkResultMatchId || !socialState.pkSessionId) return false
    await finishPkMatch(socialState.pkResultMatchId, socialState.pkSessionId)
    return true
  }, [socialState.pkResultMatchId, socialState.pkSessionId])

  const flow = useSessionFlow({
    authenticated,
    user,
    goLogin,
    allSessions: workout.sessionData.allSessions,
    setAllSessions: workout.sessionData.setAllSessions,
    setSessionTick: workout.sessionData.setSessionTick,
    workoutLists: workout.lists.workoutLists,
    setWorkoutLists: workout.lists.setWorkoutLists,
    exercises: catalog.exercises,
    setExercises: catalog.setExercises,
    saveJournalScroll: workout.journalScroll.saveJournalScroll,
    setSelected: catalog.setSelected,
    selectedExercise: catalog.selectedExercise,
    setSelectedExercise: catalog.setSelectedExercise,
    setView,
    setPostFinishGuard: sessionUi.setPostFinishGuard,
    streakReturnView: sessionUi.streakReturnView,
    setStreakSnapshot: sessionUi.setStreakSnapshot,
    setStreakReturnView: sessionUi.setStreakReturnView,
    reportPkFinish,
    showError,
    translate: t,
    activeSession: sessionUi.activeSession,
    activeSessionList: sessionUi.activeSessionList,
    setActiveSession: sessionUi.setActiveSession,
    setActiveSessionList: sessionUi.setActiveSessionList,
    setNudgeStarted: workout.sessionData.setNudgeStarted,
    setInactiveNudge: workout.sessionData.setInactiveNudge,
    setFinishAttempted: sessionUi.setFinishAttempted,
    enqueueMeme,
    flushPendingMutations: workout.mutations.flushPendingMutations,
    hasFailedMutations: workout.mutations.hasFailedMutations,
    resetMutations: workout.mutations.resetMutations,
    pkResultMatchId: socialState.pkResultMatchId,
    replaceList: workout.lists.replaceList,
    saveTarget: sessionUi.saveTarget,
    setSaveTarget: sessionUi.setSaveTarget,
    setEditingListId: workout.lists.setEditingListId,
    openPlannerExercises,
  })

  const goHome = () => {
    setFriendInviteCode(null)
    // The brand (and every other route home) pops to the right instead of
    // cutting to it: the page being left slides away and home returns
    // underneath, the same movement as a back swipe.
    if (ui.view !== "home") setNavDirection("back")
    setView("home")
    catalog.setSelected(null)
    catalog.setSelectedExercise(null)
    catalog.setSearchQuery("")
    flow.listActions.setPendingAddList(null)
    workout.lists.setEditingListId(null)
  }

  const pkFlow = usePkFlow({
    pkMatchId: socialState.pkMatchId,
    setPkMatchId: socialState.setPkMatchId,
    pkResultMatchId: socialState.pkResultMatchId,
    setPkResultMatchId: socialState.setPkResultMatchId,
    pkResultReturnView: socialState.pkResultReturnView,
    setPkResultReturnView: socialState.setPkResultReturnView,
    setPkSessionId: socialState.setPkSessionId,
    pkPick: socialState.pkPick,
    setPkPick: socialState.setPkPick,
    startPk: socialData.pk.start,
    cancelPk: socialData.pk.cancel,
    removePkMatch: socialData.pk.remove,
    respondPk: socialData.pk.respond,
    refreshPkMatches: socialData.pk.refresh,
    setActiveSession: sessionUi.setActiveSession,
    setActiveSessionList: sessionUi.setActiveSessionList,
    setView,
    setSelectedExercise: catalog.setSelectedExercise,
    setPlannerTab,
    setPostFinishGuard: sessionUi.setPostFinishGuard,
    setStreakSnapshot: sessionUi.setStreakSnapshot,
    showError,
    translate: t,
  })

  const social = useSocialFlow({
    user,
    friends: socialData.friends,
    pkMatches: socialData.pk.matches,
    addFriendByCode: socialData.friends.addFriendByCode,
    searchFriend: socialData.friends.searchFriend,
    clearInvite: socialData.friends.clearInvite,
    clearSearch: socialData.friends.clearSearch,
    acceptRequest: socialData.friends.acceptRequest,
    cancelRequest: socialData.friends.cancelRequest,
    removeFriend: socialData.friends.remove,
    setView,
    setFriendInviteCode,
    shop: socialData.shop,
    sendThrow: socialData.throwInbox.send,
    throwCounts: socialState.throwCounts,
    setThrowCounts: socialState.setThrowCounts,
    throwInFlightRef: socialState.throwInFlightRef,
    setThrowBusy: socialState.setThrowBusy,
    showToast,
    showError,
    translate: t,
  })

  // Leave guard covers the active session, the post-workout results flow
  // (meme reactions → summary → streak) and the exercise picker.
  const hasActiveSession = ui.view === "session" && Boolean(sessionUi.activeSession?.id)
  const addingExercises = Boolean(flow.listActions.pendingAddList)
  const leaveGuardActive = hasActiveSession || sessionUi.postFinishGuard || addingExercises
  // A back gesture follows the same rule as a tab leave: drop the pending add
  // (which also closes the plan editor that opened it).
  const handleGuardBack = hasActiveSession
    ? flow.session.handleBackFromSession
    : addingExercises
      ? () => { flow.listActions.handleCancelAddExercise() }
      : () => { clearMeme(); sessionUi.setPostFinishGuard(false); setView("journal") }
  const { requestLeave, leavePromptOpen, stay, leave } = useLeaveGuard(leaveGuardActive, handleGuardBack)

  // Confirming a leave during the pick flow also drops the pending add (which
  // closes the plan editor that opened it), so neither the banner nor the
  // editor covers the page the user picked.
  const requestLeaveFromNav = (action: () => void) => {
    if (!addingExercises) {
      requestLeave(action)
      return
    }
    requestLeave(() => {
      flow.listActions.handleCancelAddExercise()
      action()
    })
  }

  const showAuthGate = !authenticated && (ui.activeView === "auth" || PROTECTED_VIEWS.includes(ui.activeView))
  const handleBackFromAddFriend = () => {
    social.clearFriendProfile()
    setFriendInviteCode(null)
    setView("friends")
    catalog.setSelectedExercise(null)
  }

  const guards = useGuardedNavigation({
    requestLeave: requestLeaveFromNav,
    clearMeme,
    setPostFinishGuard: sessionUi.setPostFinishGuard,
    handleTabNavigate: nav.handleTabNavigate,
    activeView: ui.activeView,
    handleNavigate: nav.handleNavigate,
    goHome,
    goLogin,
    handleBackFromSession: flow.session.handleBackFromSession,
    handleBackFromAddFriend,
    setFriendInviteCode,
    setView,
    setSelectedExercise: catalog.setSelectedExercise,
    showAuthGate,
    plannerTab: ui.plannerTab,
    setPlannerTab,
    refreshShop: socialData.shop.refresh,
  })

  const routing = useAppRouting({
    showAuthGate,
    activeView: ui.activeView,
    authGateTab: ui.authGateTab,
    plannerTab: ui.plannerTab,
    navDirection: ui.navDirection,
    selectedExercise: catalog.selectedExercise,
    memeReaction,
    streakReturnView: sessionUi.streakReturnView,
    historyReturnView: flow.history.historyReturnView,
    questionnaireReturnView: account.questionnaireReturnView,
    prevView: ui.prevView,
    setView,
    navigateBack: nav.navigateBack,
    goHome,
    handleCloseDetail: catalog.handleCloseDetail,
    handleDoneSummary: flow.session.handleDoneSummary,
    handleBackFromHistory: flow.history.handleBackFromHistory,
    handleBackFromHistorySummary: flow.history.handleBackFromHistorySummary,
    handleDoneStreak: flow.history.handleDoneStreak,
    handleBackFromPkHistory: pkFlow.handleBackFromPkHistory,
    handleBackFromAddFriend: guards.guardedBackFromAddFriend,
    handleBackFromPk: pkFlow.handleBackFromPk,
    handleDonePkResult: pkFlow.handleDonePkResult,
    guardedBackFromSession: guards.guardedBackFromSession,
    setHistorySessions: flow.history.setHistorySessions,
    setHistoryList: flow.history.setHistoryList,
    setHistorySummaryList: flow.history.setHistorySummaryList,
  })

  // Quit reactions live inside the leave card instead of becoming a second
  // popup. Memoized so the random pick stays stable while the prompt is open.
  // The results prompt is plain — no sad meme for skipping a summary.
  const leaveReaction = useMemo(
    () => (leavePromptOpen && hasActiveSession ? buildQuitReaction(user?.memeMode) : null),
    [leavePromptOpen, hasActiveSession, user?.memeMode],
  )

  return {
    flow,
    pkFlow,
    social,
    guards,
    routing,
    goHome,
    hasActiveSession,
    leavePromptOpen,
    stay,
    leave,
    leaveReaction,
  }
}
