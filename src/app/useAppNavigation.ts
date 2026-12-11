// Utils
import type { AppView, GoLogin, OpenPlannerExercises, Setter, ViewSetter } from "../hooks/types"

import { AUTH_REQUIRED_NAV } from "./appViews"

import type { Exercise } from "../types/exercise"

/** Everything the plain navigation helpers read off the shell. */
export type AppNavigationArgs = {
  view: AppView
  authenticated: boolean
  openPlannerExercises: OpenPlannerExercises
  goLogin: GoLogin
  setView: ViewSetter
  setNavDirection: Setter<"back" | null>
  setFocusSearchOnNextPlanner: Setter<boolean>
  setFriendInviteCode: Setter<string | null>
  setSelectedExercise: Setter<Exercise | null>
  setSearchQuery: Setter<string>
}

/**
 * Every plain (unguarded) navigation entry point. The leave guard wraps these
 * at the call site, so this module stays free of session state.
 */
export const useAppNavigation = ({
  view,
  authenticated,
  openPlannerExercises,
  goLogin,
  setView,
  setNavDirection,
  setFocusSearchOnNextPlanner,
  setFriendInviteCode,
  setSelectedExercise,
  setSearchQuery,
}: AppNavigationArgs) => {
  const requireAuthOrGo = (nextView: AppView) => {
    if (authenticated) {
      setSelectedExercise(null)
      setView(nextView)
    } else {
      goLogin(nextView)
    }
  }

  const navigateBack = (target: AppView) => {
    setNavDirection("back")
    setSelectedExercise(null)
    setView(target)
  }

  const handleSearchChange = (value: string) => {
    setSearchQuery(value)
    if (view === "home" && value.trim() !== "") {
      openPlannerExercises()
      setFocusSearchOnNextPlanner(true)
    }
  }

  const handleNavigate = (next: AppView) => {
    setFriendInviteCode(null)
    if (AUTH_REQUIRED_NAV.includes(next)) requireAuthOrGo(next)
    else { setView(next); setSelectedExercise(null) }
  }

  const handleTabNavigate = (tab: AppView) => {
    setFriendInviteCode(null)
    if (tab === "home") { setView("home"); setSelectedExercise(null) }
    else if (tab === "planner") { openPlannerExercises(); setSelectedExercise(null) }
    else if (tab === "workouts") requireAuthOrGo("workouts")
    else if (tab === "journal") requireAuthOrGo("journal")
    else if (tab === "balance") requireAuthOrGo("balance")
  }

  return {
    openPlannerExercises,
    goLogin,
    requireAuthOrGo,
    navigateBack,
    handleSearchChange,
    handleNavigate,
    handleTabNavigate,
  }
}
