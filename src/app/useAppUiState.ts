// React
import { useCallback, useEffect, useRef, useState } from "react"

import type { AppView } from "../hooks/types"

// Utils
import { todayKeyLocal } from "../lib/journal"

/** Which auth form the auth screen shows. */
export type AuthMode = "login" | "signup"

/** The planner's two modes, keyed by the bottom-tab stops. */
export type PlannerTab = "exercises" | "programs"

export type AppUiStateArgs = { authenticated: boolean }

/**
 * Shell-level UI state: which view is showing, the one-shot transition
 * direction, the planner and journal selections, and the invite code a scanned
 * link brought in. No data fetching lives here, so every data hook that needs
 * the current view can read it earlier in the tree.
 */
export const useAppUiState = ({ authenticated }: AppUiStateArgs) => {
  // State
  const [view, setView] = useState<AppView>("home")
  // Sign-in or sign-up on the auth screen.
  const [authMode, setAuthMode] = useState<AuthMode>("signup")
  // Bottom tab that asked for the login gate (workouts/journal/balance). The
  // gate replaces that tab, so it keeps the tab's position for the pager.
  const [authGateTab, setAuthGateTab] = useState<AppView | null>(null)
  // One-shot transition direction set by an explicit back action. PagePush
  // consumes it during the commit of the view change; the effect below clears
  // it afterwards so an ordinary navigation is never treated as a pop.
  const [navDirection, setNavDirection] = useState<"back" | null>(null)
  const [plannerTab, setPlannerTab] = useState<PlannerTab>("exercises")
  const [focusSearchOnNextPlanner, setFocusSearchOnNextPlanner] = useState(false)
  const [journalFilterListId, setJournalFilterListId] = useState("all")
  const [journalDateKey, setJournalDateKey] = useState(() => todayKeyLocal())
  const [friendInviteCode, setFriendInviteCode] = useState<string | null>(() => {
    if (typeof window === "undefined") return null
    return new URLSearchParams(window.location.search).get("friendCode")?.trim() || null
  })

  // Actions
  const clearFocusOnNextPlanner = useCallback(
    () => setFocusSearchOnNextPlanner(false),
    [],
  )

  // The invite code is kept in state (through any login redirect) and removed
  // from the address bar so normal navigation never reopens the prompt.
  useEffect(() => {
    if (!friendInviteCode || typeof window === "undefined") return
    const url = new URL(window.location.href)
    url.searchParams.delete("friendCode")
    window.history.replaceState(window.history.state, "", url)
  }, [friendInviteCode])

  // A scanned invite opens the add-friend screen directly with the found
  // profile card. Both are derived from render state — no effect-driven setState.
  const activeView = authenticated && friendInviteCode ? "add-friend" : view

  // The view we came from, used by pages whose own back button has no fixed
  // destination (account, friends): the swipe returns to the page the user
  // actually arrived from.
  const lastViewRef = useRef<AppView>(activeView)
  const [prevView, setPrevView] = useState<AppView | null>(null)
  useEffect(() => {
    if (lastViewRef.current === activeView) return
    setPrevView(lastViewRef.current)
    lastViewRef.current = activeView
  }, [activeView])

  // Clears the one-shot direction after PagePush's layout effect has already
  // read it (layout effects run before timers), so a stale "back" cannot leak
  // into a later navigation.
  useEffect(() => {
    if (!navDirection) return undefined
    const timer = window.setTimeout(() => setNavDirection(null), 0)
    return () => window.clearTimeout(timer)
  }, [navDirection])

  return {
    view,
    setView,
    authMode,
    setAuthMode,
    authGateTab,
    setAuthGateTab,
    navDirection,
    setNavDirection,
    plannerTab,
    setPlannerTab,
    focusSearchOnNextPlanner,
    setFocusSearchOnNextPlanner,
    clearFocusOnNextPlanner,
    journalFilterListId,
    setJournalFilterListId,
    journalDateKey,
    setJournalDateKey,
    friendInviteCode,
    setFriendInviteCode,
    activeView,
    prevView,
  }
}
