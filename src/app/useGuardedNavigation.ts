// Utils
import type { AppView, Setter, ViewSetter } from "../hooks/types"

import { SWIPE_PLANNER_MODES } from "./appViews"
import type { PlannerTab } from "./useAppUiState"

import type { Exercise } from "../types/exercise"

/** Everything the guarded navigation wrappers read off the shell. */
export type GuardedNavigationArgs = {
  requestLeave: (action: () => void) => void
  clearMeme: () => void
  setPostFinishGuard: Setter<boolean>
  handleTabNavigate: (tab: AppView) => void
  /** The page on screen now, to tell a tap on its own tab from a real move. */
  activeView: AppView
  handleNavigate: (next: AppView) => void
  goHome: () => void
  goLogin: () => void
  handleBackFromSession: () => void
  handleBackFromAddFriend: () => void
  setFriendInviteCode: Setter<string | null>
  setView: ViewSetter
  setSelectedExercise: Setter<Exercise | null>
  showAuthGate: boolean
  plannerTab: PlannerTab
  setPlannerTab: Setter<PlannerTab>
  refreshShop: () => Promise<unknown>
}

/**
 * Wraps every "leave this screen" entry point in the leave guard: during a
 * session or the post-workout results it prompts, otherwise the action runs
 * unchanged. Confirmed leaves drop pending meme pages and end the results guard.
 */
export const useGuardedNavigation = ({
  requestLeave,
  clearMeme,
  setPostFinishGuard,
  handleTabNavigate,
  activeView,
  handleNavigate,
  goHome,
  goLogin,
  handleBackFromSession,
  handleBackFromAddFriend,
  setFriendInviteCode,
  setView,
  setSelectedExercise,
  showAuthGate,
  plannerTab,
  setPlannerTab,
  refreshShop,
}: GuardedNavigationArgs) => {
  const guardedAction = (action: () => void) => () => {
    clearMeme()
    setPostFinishGuard(false)
    action()
  }

  const guardedTabNavigate = (tab: AppView) => {
    // A tap on the tab that already owns the page changes nothing, so it must
    // not ask to leave: re-open the page in place and keep the flow going.
    if (tab === activeView) {
      guardedAction(() => handleTabNavigate(tab))()
      return
    }
    requestLeave(guardedAction(() => handleTabNavigate(tab)))
  }
  // The swipe order has two Build stops; both land on the planner with the
  // matching sub-tab, so a left swipe turns exercises → programs → Workouts
  // instead of skipping a step.
  const guardedSwipeNavigate = (slide: string) => requestLeave(guardedAction(() => {
    const plannerMode = (SWIPE_PLANNER_MODES as Record<string, PlannerTab | undefined>)[slide]
    if (plannerMode) {
      setFriendInviteCode(null)
      // Leaving the login gate returns the planner as it was left: the gate is
      // not a real page, so its programs stop was never visited.
      setPlannerTab(showAuthGate ? plannerTab : plannerMode)
      setSelectedExercise(null)
      setView("planner")
      return
    }
    handleTabNavigate(slide)
  }))
  const guardedNavigate = (next: AppView) => requestLeave(guardedAction(() => handleNavigate(next)))
  const guardedGoHome = () => requestLeave(guardedAction(goHome))
  const guardedLogin = () => requestLeave(guardedAction(goLogin))
  const guardedOpenAccount = () =>
    requestLeave(guardedAction(() => {
      setFriendInviteCode(null)
      setView("account")
      setSelectedExercise(null)
    }))
  const guardedOpenFriends = () =>
    requestLeave(guardedAction(() => {
      setFriendInviteCode(null)
      setView("friends")
      setSelectedExercise(null)
    }))
  const guardedOpenShop = () =>
    requestLeave(guardedAction(() => {
      setFriendInviteCode(null)
      setView("points-shop")
      setSelectedExercise(null)
      // Opening the shop is a visit: refresh so today's points show up.
      void refreshShop()
    }))
  const guardedOpenAddFriend = () =>
    requestLeave(guardedAction(() => { setView("add-friend"); setSelectedExercise(null) }))
  const guardedBackFromAddFriend = () => requestLeave(guardedAction(handleBackFromAddFriend))
  const guardedBackFromSession = () => requestLeave(guardedAction(handleBackFromSession))

  return {
    guardedTabNavigate,
    guardedSwipeNavigate,
    guardedNavigate,
    guardedGoHome,
    guardedLogin,
    guardedOpenAccount,
    guardedOpenFriends,
    guardedOpenShop,
    guardedOpenAddFriend,
    guardedBackFromAddFriend,
    guardedBackFromSession,
  }
}
