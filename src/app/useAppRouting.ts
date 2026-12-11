// Utils
import type { AppView, Setter, ViewSetter } from "../hooks/types"
import type { MemeReaction } from "../hooks/useMemeQueue"

import {
  BALANCE_TAB_VIEWS,
  JOURNAL_RETURN_VIEWS,
  JOURNAL_TAB_VIEWS,
  SWIPE_TAB_ORDER,
  SWIPE_TAB_VIEWS,
  WORKOUT_TAB_VIEWS,
} from "./appViews"
import { pageTransitionFor } from "./pageTransition"
import type { PlannerTab } from "./useAppUiState"

import type { Exercise } from "../types/exercise"
import type { Session, WorkoutList } from "../types/workout"

/** Everything the router reads off the shell. */
export type AppRoutingArgs = {
  showAuthGate: boolean
  activeView: AppView
  authGateTab: AppView | null
  plannerTab: PlannerTab
  navDirection: "back" | null
  selectedExercise: Exercise | null
  memeReaction: MemeReaction | null
  streakReturnView: AppView
  historyReturnView: AppView
  questionnaireReturnView: AppView
  prevView: AppView | null
  setView: ViewSetter
  navigateBack: (view: AppView) => void
  goHome: () => void
  handleCloseDetail: () => void
  handleDoneSummary: () => void
  handleBackFromHistory: () => void
  handleBackFromHistorySummary: () => void
  handleDoneStreak: () => Promise<void>
  handleBackFromPkHistory: () => void
  handleBackFromAddFriend: () => void
  handleBackFromPk: () => void
  handleDonePkResult: () => void
  guardedBackFromSession: () => void
  setHistorySessions: Setter<Session[]>
  setHistoryList: Setter<WorkoutList | null>
  setHistorySummaryList: Setter<WorkoutList | null>
}

/**
 * Turns the current view into the shell's routing facts: whether the login
 * gate is showing, the push/pop depth, which bottom tab owns the page, whether
 * a swipe is available and what "back" means on this screen.
 */
export const useAppRouting = ({
  showAuthGate,
  activeView,
  authGateTab,
  plannerTab,
  navDirection,
  selectedExercise,
  memeReaction,
  streakReturnView,
  historyReturnView,
  questionnaireReturnView,
  prevView,
  setView,
  navigateBack,
  goHome,
  handleCloseDetail,
  handleDoneSummary,
  handleBackFromHistory,
  handleBackFromHistorySummary,
  handleDoneStreak,
  handleBackFromPkHistory,
  handleBackFromAddFriend,
  handleBackFromPk,
  handleDonePkResult,
  guardedBackFromSession,
  setHistorySessions,
  setHistoryList,
  setHistorySummaryList,
}: AppRoutingArgs) => {
  // Page key + depth drive the push/pop direction of the page transition.
  const pageTransition = pageTransitionFor({
    view: activeView,
    selectedExercise,
    showAuthGate,
    direction: navDirection,
  })

  // Back navigations announce their direction explicitly: a sibling sub-page
  // (plan-schedule → account) has the same depth as a forward push, so depth
  // alone cannot tell the two apart.
  const resolveBackAction = (): (() => void) | null => {
    if (showAuthGate) return goHome
    if (selectedExercise) return handleCloseDetail
    switch (activeView) {
      case "session": return guardedBackFromSession
      case "summary": return handleDoneSummary
      case "history": return handleBackFromHistory
      case "history-summary": return handleBackFromHistorySummary
      case "workout-history":
        return () => {
          setHistorySessions([])
          setHistoryList(null)
          setHistorySummaryList(null)
          setView("journal")
        }
      case "personal-records": return () => setView("journal")
      case "streak": return handleDoneStreak
      case "structural-balance": return () => setView("balance")
      case "account": return () => navigateBack(prevView || "home")
      case "timer-alerts":
      case "plan-schedule": return () => navigateBack("account")
      case "questionnaire": return () => navigateBack(questionnaireReturnView)
      case "friends": return () => navigateBack(prevView || "home")
      case "pk-history": return handleBackFromPkHistory
      case "add-friend": return handleBackFromAddFriend
      case "pk": return handleBackFromPk
      case "pk-result": return handleDonePkResult
      default: return null
    }
  }
  const canSwipeBack = Boolean(resolveBackAction())
  const handleSwipeBack = () => { resolveBackAction()?.() }

  const streakTab = streakReturnView === "journal" ? "journal" : "workouts"
  const tabId = showAuthGate && authGateTab ? authGateTab
    : activeView === "friends" || activeView === "add-friend" || activeView === "pk-history" ? null
    : activeView === "home" ? "home"
      : activeView === "planner" ? "planner"
      : JOURNAL_TAB_VIEWS.includes(activeView)
        || (activeView === "streak" && streakTab === "journal")
        || (activeView === "history-summary" && JOURNAL_RETURN_VIEWS.includes(historyReturnView)) ? "journal"
        : BALANCE_TAB_VIEWS.includes(activeView) ? "balance"
          : WORKOUT_TAB_VIEWS.includes(activeView)
            || (activeView === "streak" && streakTab === "workouts") ? "workouts"
            : "home"

  // Swiping walks the bottom tabs, one page per swipe. A drill-down borrows
  // its tab's position (the same owner the tab bar highlights), so the gesture
  // never dies on a sub-page; the meme page and the standalone pages (account,
  // friends, shop …) keep it off. The auth gate keeps the tab that opened it,
  // so a guest can still swipe out of the login screen toward the planner.
  const swipeOwner = activeView === "streak"
    ? streakTab
    : SWIPE_TAB_VIEWS.includes(activeView) ? tabId : null
  const swipeSlide = showAuthGate && authGateTab
    ? authGateTab
    : swipeOwner === "planner" && plannerTab === "programs" ? "planner-programs" : swipeOwner
  const swipeTabIndex = swipeSlide ? SWIPE_TAB_ORDER.indexOf(swipeSlide) : -1
  const swipeTabsEnabled = swipeTabIndex >= 0
    && !selectedExercise
    && !memeReaction

  return {
    showAuthGate,
    pageTransition,
    resolveBackAction,
    canSwipeBack,
    handleSwipeBack,
    tabId,
    swipeTabIndex,
    swipeTabsEnabled,
  }
}
