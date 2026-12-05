// React
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import {
  useAccountActions,
  useAppLanguage,
  useAppTheme,
  useAuthBootstrap,
  useExerciseCatalog,
  useExerciseCrud,
  useFriends,
  useHistoryActions,
  useJournalScroll,
  useLeaveGuard,
  useListExercises,
  useMemeQueue,
  usePkList,
  usePoints,
  useSessionActions,
  useSessionData,
  useSessionMutations,
  useThemeFavicon,
  useThrowInbox,
  useToast,
  useTransientError,
  useWeighIns,
  useWorkoutLists,
} from "../hooks/index.js"

// Components
import {
  AppHeader,
  AppShell,
  CustomExerciseForm,
  EditWorkoutView,
  ExerciseLibrary,
  LeavePrompt,
  MobileTabBar,
  PagePush,
  PickBanner,
  SavePanel,
  ScrollArea,
  SwipeTabs,
  ThrowHitOverlay,
  Toast,
} from "../components/index.js"
import { AppView } from "./AppView/AppView.jsx"
import { pageTransitionFor } from "./pageTransition.js"

// Utils
import { finishPkMatch, logout, proposePkExercise, readyPkMatch, updateProfile } from "../lib/index.js"
import { todayKeyLocal } from "../lib/journal.js"
import { buildQuitReaction } from "../lib/memes.js"
import { exerciseName } from "../lib/muscles.js"
import { clearStoredLanguage, flyThrow, normalizeLang, stickToAvatar } from "../utils/index.js"

// Styles
import "./App.css"

// Constants
const PROTECTED_VIEWS = [
  "workouts", "journal", "balance", "structural-balance", "session", "summary",
  "history", "history-summary", "workout-history", "account", "timer-alerts",
  "friends", "add-friend", "questionnaire", "plan-schedule", "personal-records", "streak",
  "points-shop",
  "pk", "pk-result", "pk-history",
]
const AUTH_REQUIRED_NAV = ["workouts", "journal", "balance"]
// Left-to-right order of the bottom tabs; horizontal swipes walk this list.
// Build contributes two stops (exercises, then programs), so one left swipe
// carries on from exercises to programs and the next one on to Workouts.
const SWIPE_TAB_ORDER = ["home", "planner", "planner-programs", "workouts", "journal", "balance"]
const SWIPE_PLANNER_MODES = { planner: "exercises", "planner-programs": "programs" }
// Build's two stops are the same bottom tab, so stepping between them must not
// turn the page (a full sweep carried the search bar and cards away). The step
// commits like a swipe but animates like a click on the planner's mode tab.
const SOFT_SWIPE_PAIRS = [["planner", "planner-programs"]]
// Pages that live inside a bottom tab swipe as well: a drill-down (a workout's
// sessions, personal records, structural balance, …) still turns to the
// neighbouring tab one step at a time instead of swallowing the gesture.
const SWIPE_TAB_VIEWS = [
  "home", "planner", "workouts", "session", "summary", "history",
  "history-summary", "pk-result", "journal", "personal-records",
  "workout-history", "balance", "structural-balance",
]
const JOURNAL_TAB_VIEWS = ["journal", "personal-records", "workout-history"]
const WORKOUT_TAB_VIEWS = ["workouts", "session", "summary", "history", "history-summary", "pk-result"]
const BALANCE_TAB_VIEWS = ["balance", "structural-balance"]
const JOURNAL_RETURN_VIEWS = ["journal", "personal-records", "workout-history"]
const THROW_ERROR_KEYS = {
  PK_BAD_REQUEST: "throw.badRequest",
  PK_NOT_FOUND: "throw.noTarget",
  PK_FORBIDDEN: "throw.forbiddenError",
  TIMEOUT: "throw.timeoutError",
}

export const App = () => {
  // Params
  const { t, i18n } = useTranslation()
  const { current: memeReaction, enqueue: enqueueMeme, dismiss: dismissMeme, clear: clearMeme } = useMemeQueue()
  const { error, showError, clearError } = useTransientError()
  const { toast, showToast } = useToast()
  const { theme, handlePickTheme, handleToggleTheme } = useAppTheme()
  // Declared after the theme effect so the CSS variables already resolve to
  // the new palette when the favicon SVG is generated.
  useThemeFavicon(theme)
  const { authLoaded, user, setUser, authenticated } = useAuthBootstrap()
  useAppLanguage({ user, i18n })

  // State
  const [view, setView] = useState("home")
  // Bottom tab that asked for the login gate (workouts/journal/balance). The
  // gate replaces that tab, so it keeps the tab's position for the pager.
  const [authGateTab, setAuthGateTab] = useState(null)
  // One-shot transition direction set by an explicit back action. PagePush
  // consumes it during the commit of the view change; the effect below clears
  // it afterwards so an ordinary navigation is never treated as a pop.
  const [navDirection, setNavDirection] = useState(null)
  const [plannerTab, setPlannerTab] = useState("exercises")
  const [focusSearchOnNextPlanner, setFocusSearchOnNextPlanner] = useState(false)
  const clearFocusOnNextPlanner = useCallback(
    () => setFocusSearchOnNextPlanner(false),
    [],
  )
  const [journalFilterListId, setJournalFilterListId] = useState("all")
  const [journalDateKey, setJournalDateKey] = useState(() => todayKeyLocal())
  const [activeSession, setActiveSession] = useState(null)
  const [activeSessionList, setActiveSessionList] = useState(null)
  const [saveTarget, setSaveTarget] = useState(null)
  const [recentRequested, setRecentRequested] = useState(false)
  const [finishAttempted, setFinishAttempted] = useState(false)
  const [streakSnapshot, setStreakSnapshot] = useState({ weeks: 0, totalDays: 0 })
  const [streakReturnView, setStreakReturnView] = useState("workouts")
  const [postFinishGuard, setPostFinishGuard] = useState(false)
  const [friendInviteCode, setFriendInviteCode] = useState(() => {
    if (typeof window === "undefined") return null
    return new URLSearchParams(window.location.search).get("friendCode")?.trim() || null
  })
  const [pkMatchId, setPkMatchId] = useState(null)
  const [pkResultMatchId, setPkResultMatchId] = useState(null)
  // Where the result page goes back to: the workout flow or PK history.
  const [pkResultReturnView, setPkResultReturnView] = useState("workouts")
  const [pkSessionId, setPkSessionId] = useState(null)
  // PK exercise picking: { matchId } while the planner is used as a picker.
  const [pkPick, setPkPick] = useState(null)
  const [throwBusy, setThrowBusy] = useState(false)
  // Session-local per-friend counts. Server-side daily quota is disabled for QA,
  // but the four throw buttons still disable after ten successful throws.
  const [throwCounts, setThrowCounts] = useState({})
  const throwInFlightRef = useRef(false)

  // Actions — navigation helpers are plain closures shared with feature hooks.
  // Every entry into the planner that means "browse movements" resets the tab;
  // only the Browse programs button opens the Programs tab directly.
  const openPlannerExercises = () => {
    setPlannerTab("exercises")
    setView("planner")
  }
  const goLogin = (tab = null) => {
    setAuthMode("login")
    setSelectedExercise(null)
    setAuthGateTab(tab)
    setView("auth")
  }
  const goHome = () => {
    setFriendInviteCode(null)
    // The brand (and every other route home) pops to the right instead of
    // cutting to it: the page being left slides away and home returns
    // underneath, the same movement as a back swipe.
    if (view !== "home") setNavDirection("back")
    setView("home")
    setSelected(null)
    setSelectedExercise(null)
    setSearchQuery("")
    setPendingAddList(null)
    setLastAdded(null)
    setEditingListId(null)
  }
  const requireAuthOrGo = (nextView) => {
    if (authenticated) {
      setSelectedExercise(null)
      setView(nextView)
    } else {
      goLogin(nextView)
    }
  }
  const reportPkFinish = useCallback(async () => {
    if (!pkResultMatchId || !pkSessionId) return false
    await finishPkMatch(pkResultMatchId, pkSessionId)
    return true
  }, [pkResultMatchId, pkSessionId])

  const handleLogout = () => {
    // Server-side revocation makes the session unusable even if the cookie
    // was stolen. Local UI state is cleared regardless of the network result.
    logout().catch(() => {})
    setUser(null)
    clearMeme()
    setInactiveNudge(null)
    resetNudge()
    setPostFinishGuard(false)
    // Drop the cached account language so the guest UI follows the browser.
    clearStoredLanguage()
    setFinishAttempted(false)
    setWorkoutLists([])
    setAllSessions([])
    setPendingAddList(null)
    setLastAdded(null)
    setEditingListId(null)
    setShowCustomForm(false)
    setExercises(null)
    setActiveSession(null)
    setActiveSessionList(null)
    resetMutations()
    setHistorySessions([])
    setHistoryList(null)
    setHistorySummaryList(null)
    setHistorySummarySession(null)
    setSummarySession(null)
    setSummaryList(null)
    setWeighIns(null)
    clearFriends()
    setFriendInviteCode(null)
    setView("home")
    setSearchQuery("")
  }

  // Hooks — ordered so the original effect order (theme → auth → language →
  // catalog → lists → session cache → weigh-ins) is preserved.
  const {
    exercises,
    setExercises,
    selected,
    setSelected,
    selectedExercise,
    setSelectedExercise,
    searchQuery,
    setSearchQuery,
    searching,
    searchResults,
    sortAlpha,
    sortByDifficulty,
    setSortAlpha,
    setSortByDifficulty,
    hierarchy,
    equipments,
    viewedTargets,
    selectedTarget,
    selectedCategory,
    handleSelectTarget,
    handleSelectCategory,
    handleSelectEquipment,
    handleSelectMuscle,
    handleSelectExercise,
    handleCloseDetail,
    handleOpenFromWorkout,
  } = useExerciseCatalog({
    authenticated,
    language: i18n.language,
    showError,
    translate: t,
    openPlannerExercises,
  })

  const {
    workoutLists,
    setWorkoutLists,
    setEditingListId,
    listsGenerationRef,
    editingList,
    replaceList,
    handleCreateList,
    handleCreateListFromSave,
    handleAddPreset,
    handleRenameList,
    handleRemoveList,
  } = useWorkoutLists({
    authenticated,
    exercises,
    goLogin,
    saveTarget,
    showError,
    translate: t,
    language: i18n.language,
    setJournalFilterListId,
  })

  // Session writes are serialized here so stale responses cannot overwrite
  // newer edits, and failures block Finish.
  const {
    handleLogSet,
    handleUpdateSet,
    handleDeleteSet,
    flushPendingMutations,
    hasFailedMutations,
    resetMutations,
  } = useSessionMutations({ setActiveSession, showError, translate: t, effortScale: user?.effortScale })

  const {
    allSessions,
    setAllSessions,
    setSessionTick,
    inactiveNudge,
    setInactiveNudge,
    nudgeStarted,
    setNudgeStarted,
    resetNudge,
    recoveryLoading,
    journalLoading,
    journalSessions,
    exerciseTotal,
    invalidFinishIds,
    recovery,
    recentRows,
    recentLoading,
  } = useSessionData({
    authenticated,
    authLoaded,
    view,
    user,
    exercises,
    workoutLists,
    hierarchy,
    viewedTargets,
    journalFilterListId,
    finishAttempted,
    activeSession,
    recentRequested,
  })

  const {
    weighIns,
    setWeighIns,
    savingWeighIn,
    backfillWeighInHistory,
    handleLogWeighIn,
    handleDeleteWeighIn,
    handleSetTargetWeight,
  } = useWeighIns({ authenticated, view, setUser, showError, translate: t })

  const { saveJournalScroll } = useJournalScroll({
    view,
    journalLoading,
    weighIns,
  })

  const {
    historySessions,
    setHistorySessions,
    historyList,
    setHistoryList,
    historySummaryList,
    setHistorySummaryList,
    historySummarySession,
    setHistorySummarySession,
    historyReturnView,
    handleShowHistory,
    handleShowAllHistory,
    handleOpenJournalSession,
    handleOpenPersonalRecords,
    handleOpenStreak,
    handleDoneStreak,
    handleOpenPersonalRecordsSession,
    handleBackFromHistory,
    handleOpenHistorySummary,
    handleBackFromHistorySummary,
    handleDeleteHistorySession,
    handleClearHistorySessions,
  } = useHistoryActions({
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
    translate: t,
  })

  const {
    startingSession,
    summarySession,
    setSummarySession,
    summaryList,
    setSummaryList,
    handleStartSession,
    handleStartFirstScheduledWorkout,
    handleFinishSession,
    handleDoneSummary,
    handleBackFromSession,
  } = useSessionActions({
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
    nudgeStarted,
    setNudgeStarted,
    setInactiveNudge,
    finishAttempted,
    setFinishAttempted,
    setPostFinishGuard,
    enqueueMeme,
    showError,
    translate: t,
    flushPendingMutations,
    hasFailedMutations,
    resetMutations,
    setStreakSnapshot,
    setStreakReturnView,
    pkResultMatchId,
  })

  const {
    pendingAddList,
    setPendingAddList,
    lastAdded,
    setLastAdded,
    pendingAddExerciseIds,
    handleEditWorkout,
    handleCloseEditWorkout,
    handleEditAddExercise,
    handleCancelAddExercise,
    handleFinishAddExercise,
    handleUpdateWorkoutSettings,
    handleAddExerciseToList,
    handleReorderExercises,
    handleSaveDirect,
    handleCardSave,
    handleAddToList,
    handleRemoveExercise,
  } = useListExercises({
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
    translate: t,
    setView,
    setEditingListId,
    openPlannerExercises,
  })

  const {
    showCustomForm,
    setShowCustomForm,
    handleCreateExercise,
    handleUpdateExercise,
    handleDeleteExercise,
    handleOpenCustomInEdit,
    handleCloseCustomForm,
  } = useExerciseCrud({
    authenticated,
    setExercises,
    workoutLists,
    setWorkoutLists,
    addExerciseToList: handleAddExerciseToList,
    goLogin,
    openPlannerExercises,
    setSelected,
    setSelectedExercise,
  })

  const {
    authMode,
    setAuthMode,
    questionnaireReturnView,
    setQuestionnaireReturnView,
    savingQuestionnaire,
    handleAuth,
    handleUpdateProfile,
    handleUpdateQuestionnaire,
    handleDeleteAccount,
  } = useAccountActions({
    setUser,
    exercises,
    language: i18n.language,
    setView,
    setSelectedExercise,
    listsGenerationRef,
    setWorkoutLists,
    showError,
    translate: t,
    backfillWeighInHistory,
    handleLogout,
  })

  // The palette lives in localStorage, but the monthly report email is rendered
  // on the server, so mirror the active theme onto the account. Best-effort: a
  // failed write only means the next email keeps the previous palette.
  useEffect(() => {
    if (!authenticated || !user) return
    if ((user.theme || "dark") === theme) return
    updateProfile({ theme }).catch(() => {})
  }, [authenticated, user, theme])

  const {
    friends,
    loading: friendsLoading,
    busy: friendsBusy,
    invite: friendInvite,
    searchResult: friendSearchResult,
    searching: friendsSearching,
    addFriendByCode,
    searchFriend,
    clearSearch,
    acceptRequest,
    cancelRequest,
    remove: removeFriend,
    refresh: refreshFriends,
    clearFriends,
    clearInvite,
  } = useFriends({
    authenticated,
    view,
    inviteCode: friendInviteCode,
    selfCode: user?.friendCode,
    showError,
    translate: t,
  })

  const {
    matches: pkMatches,
    refresh: refreshPkMatches,
    start: startPk,
    cancel: cancelPk,
    remove: removePkMatch,
    respond: respondPk,
    busy: pkRequestBusy,
  } = usePkList({
    authenticated,
    userId: user?.id,
    activeMatchId: pkMatchId,
    onUserEvent: refreshFriends,
    showError,
    translate: t,
  })
  const { throwBatch, send: sendThrow, dismiss: dismissThrow } = useThrowInbox({
    authenticated,
    userId: user?.id,
    userName: user?.name || user?.email,
    showError,
    translate: t,
  })
  const pointsShop = usePoints({
    authenticated,
    userId: user?.id,
    showToast,
    translate: t,
  })

  const throwCountsByFriend = useMemo(() => {
    if (!user?.id) return {}
    const prefix = `${user.id}:`
    return Object.fromEntries(Object.entries(throwCounts)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, count]) => [key.slice(prefix.length), count]))
  }, [throwCounts, user?.id])

  // Red dot on the Friends menu entry: an unanswered friend request or an
  // incoming PK invitation. Both lists load globally so any screen can show it.
  const hasSocialAlert = Boolean(user?.id) && (
    (friends?.incoming?.length || 0) > 0
    || pkMatches.some((match) => match.status === "inviting" && match.creatorId !== user?.id)
  )

  // The invite code is kept in state (through any login redirect) and removed
  // from the address bar so normal navigation never reopens the prompt.
  useEffect(() => {
    if (!friendInviteCode || typeof window === "undefined") return
    const url = new URL(window.location.href)
    url.searchParams.delete("friendCode")
    window.history.replaceState(window.history.state, "", url)
  }, [friendInviteCode])

  // Stable friend handlers (declared before the auth-loaded early return so
  // the QR scanner's camera effect does not restart on unrelated renders).
  // The profile card sends the request only after an explicit Add click.
  const handleAddFriend = useCallback(async (user) => {
    const code = typeof user === "string" ? user : user?.friendCode
    if (!code) return
    await addFriendByCode(code)
    clearInvite()
    clearSearch()
    setFriendInviteCode(null)
    setView("friends")
  }, [addFriendByCode, clearInvite, clearSearch])
  const clearFriendProfile = useCallback(() => {
    clearInvite()
    clearSearch()
  }, [clearInvite, clearSearch])
  const handleSearchFriend = useCallback((query) => {
    clearInvite()
    return searchFriend(query)
  }, [clearInvite, searchFriend])

  // Leave guard covers the active session and the post-workout results flow
  // (meme reactions → summary → streak). Called before the early return for
  // !authLoaded (Rules of Hooks) and after handleBackFromSession is defined.
  const hasActiveSession = view === "session" && Boolean(activeSession?.id)
  const leaveGuardActive = hasActiveSession || postFinishGuard
  const handleGuardBack = hasActiveSession
    ? handleBackFromSession
    : () => { clearMeme(); setPostFinishGuard(false); setView("journal") }
  const { requestLeave, leavePromptOpen, stay, leave } = useLeaveGuard(leaveGuardActive, handleGuardBack)

  // A scanned invite opens the add-friend screen directly with the found
  // profile card. Both are derived from render state — no effect-driven setState.
  const inviteFound = friendInvite?.status === "found"
  const friendProfile = friendSearchResult || (inviteFound ? friendInvite.user : null)
  const activeView = authenticated && friendInviteCode ? "add-friend" : view

  // The view we came from, used by pages whose own back button has no fixed
  // destination (account, friends): the swipe returns to the page the user
  // actually arrived from.
  const lastViewRef = useRef(activeView)
  const [prevView, setPrevView] = useState(null)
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

  // Quit reactions live inside the leave card instead of becoming a second
  // popup. Memoized so the random pick stays stable while the prompt is open.
  // The results prompt is plain — no sad meme for skipping a summary.
  const leaveReaction = useMemo(
    () => (leavePromptOpen && hasActiveSession ? buildQuitReaction(user?.memeMode) : null),
    [leavePromptOpen, hasActiveSession, user?.memeMode],
  )

  if (!authLoaded) {
    return (
      <div className="app">
        <div className="app-body">
          <ScrollArea id="main-content">
            <section className="loading">
              <span className="spinner" aria-hidden="true"></span> {t("nav.loading")}
            </section>
          </ScrollArea>
        </div>
      </div>
    )
  }

  const showAuthGate = !authenticated && (activeView === "auth" || PROTECTED_VIEWS.includes(activeView))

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
  const navigateBack = (target) => {
    setNavDirection("back")
    setSelectedExercise(null)
    setView(target)
  }

  const handleSearchChange = (value) => {
    setSearchQuery(value)
    if (view === "home" && value.trim() !== "") {
      openPlannerExercises()
      setFocusSearchOnNextPlanner(true)
    }
  }

  const handleNavigate = (next) => {
    setFriendInviteCode(null)
    if (AUTH_REQUIRED_NAV.includes(next)) requireAuthOrGo(next)
    else { setView(next); setSelectedExercise(null) }
  }

  const handleTabNavigate = (tab) => {
    setFriendInviteCode(null)
    if (tab === "home") { setView("home"); setSelectedExercise(null) }
    else if (tab === "planner") { openPlannerExercises(); setSelectedExercise(null) }
    else if (tab === "workouts") requireAuthOrGo("workouts")
    else if (tab === "journal") requireAuthOrGo("journal")
    else if (tab === "balance") requireAuthOrGo("balance")
  }

  // Every "leave" entry point goes through requestLeave: during a session or
  // the post-workout results it prompts; otherwise the action runs unchanged.
  // Confirmed leaves drop pending meme pages and end the results guard.
  const guardedAction = (action) => () => {
    clearMeme()
    setPostFinishGuard(false)
    action()
  }
  const guardedTabNavigate = (tab) => requestLeave(guardedAction(() => handleTabNavigate(tab)))
  // The swipe order has two Build stops; both land on the planner with the
  // matching sub-tab, so a left swipe turns exercises → programs → Workouts
  // instead of skipping a step.
  const guardedSwipeNavigate = (slide) => requestLeave(guardedAction(() => {
    const plannerMode = SWIPE_PLANNER_MODES[slide]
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
  const guardedNavigate = (next) => requestLeave(guardedAction(() => handleNavigate(next)))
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
      void pointsShop.refresh()
    }))

  const guardedOpenAddFriend = () =>
    requestLeave(guardedAction(() => { setView("add-friend"); setSelectedExercise(null) }))
  const handleBackFromAddFriend = () =>
    requestLeave(guardedAction(() => {
      clearFriendProfile()
      setFriendInviteCode(null)
      setView("friends")
      setSelectedExercise(null)
    }))

  const handleAcceptFriend = (id) => acceptRequest(id)
  const handleCancelFriendRequest = (id) => cancelRequest(id)
  const handleRemoveFriend = (id) => removeFriend(id)

  // PK handlers. The ready endpoint is idempotent, so resuming a match simply
  // re-fetches the caller's own session and workout list from the server.
  const handleStartPk = async (friend) => {
    const found = await startPk(friend?.id)
    if (found?.id) {
      setPkMatchId(found.id)
      setView("pk")
    }
  }
  const handleOpenPk = (matchId) => {
    setPkMatchId(matchId)
    setView("pk")
  }
  // Choosing a PK's exercises opens the normal planner browser; tapping a
  // card's add button proposes that movement and goes straight back to the PK.
  const handleOpenPkExercisePicker = (matchId) => {
    setPkPick({ matchId })
    setPlannerTab("exercises")
    setSelectedExercise(null)
    setView("planner")
  }
  const handleSavePkPick = async (exercise) => {
    const matchId = pkPick?.matchId
    if (!matchId || !exercise?.id) return
    try {
      await proposePkExercise(matchId, exercise.id)
    } catch (err) {
      console.error(err)
      showError(t("pk.proposeError"))
      return
    }
    setPkPick(null)
    // The detail page is an overlay over the planner, so close it as well; the
    // save then lands back on the PK exactly like the card's add button.
    setSelectedExercise(null)
    setView("pk")
  }
  const handleBackFromPk = () => {
    setPkMatchId(null)
    setView("friends")
    // Cancelled or declined invitations no longer exist, so drop the stale row.
    refreshPkMatches()
  }
  const enterPkSession = (match, session, list) => {
    if (!session?.id || !list?.id) return
    setPkResultMatchId(match?.id || pkMatchId)
    setPkSessionId(session.id)
    setActiveSession(session)
    setActiveSessionList(list)
    setView("session")
  }
  const handleStartPkSession = ({ match, session, list }) => enterPkSession(match, session, list)
  const handleResumePkSession = async (match) => {
    try {
      const data = await readyPkMatch(match.id)
      enterPkSession(data?.match || match, data?.session, data?.list)
    } catch (err) {
      console.error(err)
      showError(t("pk.readyError"))
    }
  }
  const handleOpenPkResult = (matchId) => {
    setPkResultReturnView("workouts")
    setPkResultMatchId(matchId)
    setView("pk-result")
  }
  const handleOpenPkResultFromHistory = (matchId) => {
    setPkResultReturnView("pk-history")
    setPkResultMatchId(matchId)
    setView("pk-result")
  }
  const handleDonePkResult = () => {
    refreshPkMatches()
    setPostFinishGuard(false)
    setPkMatchId(null)
    setPkResultMatchId(null)
    setPkSessionId(null)
    // Reviewing an old result keeps the finished workout flow untouched.
    if (pkResultReturnView === "pk-history") {
      setView("pk-history")
      return
    }
    setStreakSnapshot({ weeks: 0, totalDays: 0 })
    setView("workouts")
  }
  const handleCancelPk = (matchId) => {
    cancelPk(matchId).catch(() => {})
  }
  // An invitation is answered without leaving the Friends screen; accepting
  // opens the match so the exercise list can be planned right away.
  const handleAcceptPk = async (matchId) => {
    const next = await respondPk(matchId, true).catch(() => null)
    if (!next) return
    setPkMatchId(matchId)
    setView("pk")
  }
  const handleDeclinePk = (matchId) => {
    respondPk(matchId, false).catch(() => {})
  }
  const handleOpenPkHistory = () => {
    setPkMatchId(null)
    setPkResultMatchId(null)
    setView("pk-history")
  }
  const handleBackFromPkHistory = () => setView("friends")
  const handleDeletePkMatch = async (matchId) => {
    await removePkMatch(matchId)
    if (pkResultMatchId === matchId) setPkResultMatchId(null)
  }
  // One tap sends one item. The sender watches a local projectile fly from the
  // tapped button to the real avatar; the full-screen overlay is receiver-only.
  const handleThrowTo = async ({ toUser, type, source = "friend", matchId = null, fromEl, toEl }) => {
    if (throwInFlightRef.current) return
    if (!toUser?.id) {
      showError(t("throw.noTarget"))
      return
    }
    // Only redeemed stock can be thrown; the toast names the missing item.
    if (!pointsShop.canThrow(type)) {
      showToast(t(`shop.insufficient.${type}`))
      return
    }
    throwInFlightRef.current = true
    setThrowBusy(true)
    try {
      if (toEl) {
        flyThrow({
          fromEl,
          toEl,
          type,
          onHit: (avatar) => stickToAvatar({ avatarEl: avatar, type }),
        })
      }
      await sendThrow({ toUser, type, source, matchId })
      pointsShop.spend(type)
      const countKey = `${user?.id || "guest"}:${toUser.id}`
      setThrowCounts((prev) => ({
        ...prev,
        [countKey]: Math.min(10, (prev[countKey] || 0) + 1),
      }))
    } catch (err) {
      console.error(err)
      if (err?.code === "INSUFFICIENT_ITEMS") {
        showToast(t(`shop.insufficient.${type}`))
        void pointsShop.refresh()
      } else {
        showError(t(THROW_ERROR_KEYS[err?.code] || "throw.sendError"))
      }
    } finally {
      throwInFlightRef.current = false
      setThrowBusy(false)
    }
  }

  const guardedBackFromSession = () => requestLeave(guardedAction(handleBackFromSession))

  // The edge-swipe gesture performs the same back action as the page's own
  // back button; `null` means the current screen has nothing to go back to.
  const resolveBackAction = () => {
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
    : view === "home" ? "home"
      : view === "planner" ? "planner"
      : JOURNAL_TAB_VIEWS.includes(view)
        || (view === "streak" && streakTab === "journal")
        || (view === "history-summary" && JOURNAL_RETURN_VIEWS.includes(historyReturnView)) ? "journal"
        : BALANCE_TAB_VIEWS.includes(view) ? "balance"
          : WORKOUT_TAB_VIEWS.includes(view)
            || (view === "streak" && streakTab === "workouts") ? "workouts"
            : "home"

  const banner = pendingAddList && view !== "session" ? (
    <PickBanner
      listName={pendingAddList.name}
      addedExerciseName={lastAdded?.exercise
        ? exerciseName(lastAdded.exercise, normalizeLang(i18n.language))
        : null}
      onDone={handleFinishAddExercise}
      onCancel={handleCancelAddExercise}
    />
  ) : null

  const librarySidebar = exercises && !showAuthGate ? (
    <ExerciseLibrary
      hierarchy={hierarchy}
      exercises={exercises}
      selectedCategory={selected?.category || null}
      selectedTarget={selected?.target || null}
      onSelectCategory={handleSelectCategory}
      onSelectTarget={handleSelectTarget}
      onSelectExercise={handleSelectExercise}
      recentTouched={recentRows.touched}
      recentUnexplored={recentRows.unexplored}
      recentLoading={recentLoading}
      onRequestRecent={() => setRecentRequested(true)}
      sortByAlpha={sortAlpha}
      sortByDifficulty={sortByDifficulty}
      showMuscleBubbles={user?.showMuscleBubbles ?? 1}
    />
  ) : null

  const homeInactiveReaction = inactiveNudge && inactiveNudge.userId === user?.id ? inactiveNudge.reaction : null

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

  const body = (
    <SwipeTabs
      enabled={swipeTabsEnabled}
      // The gate has no back snapshot for PagePush, so the whole width belongs
      // to the page turn there.
      backEdge={canSwipeBack && !showAuthGate}
      tabs={SWIPE_TAB_ORDER}
      activeIndex={swipeTabIndex}
      softPairs={SOFT_SWIPE_PAIRS}
      onNavigate={guardedSwipeNavigate}
    >
    <PagePush
      pageKey={pageTransition.key}
      depth={pageTransition.depth}
      directionHint={pageTransition.direction}
      morph={pageTransition.morph === true}
      canGoBack={canSwipeBack}
      onBack={handleSwipeBack}
    >
    <AppView
      banner={banner}
      showAuthGate={showAuthGate}
      authMode={authMode}
      handleAuth={handleAuth}
      goHome={goHome}
      goLogin={guardedLogin}
      memeReaction={memeReaction}
      dismissMeme={dismissMeme}
      selectedExercise={selectedExercise}
      handleCloseDetail={handleCloseDetail}
      pendingAddList={pendingAddList}
      handleSaveDirect={handleSaveDirect}
      setSaveTarget={setSaveTarget}
      handleUpdateExercise={handleUpdateExercise}
      handleDeleteExercise={handleDeleteExercise}
      t={t}
      view={activeView}
      activeSession={activeSession}
      activeSessionList={activeSessionList}
      librarySidebar={librarySidebar}
      user={user}
      friends={friends}
      friendsLoading={friendsLoading}
      friendsBusy={friendsBusy}
      friendProfile={friendProfile}
      friendsSearching={friendsSearching}
      handleAddFriend={handleAddFriend}
      handleSearchFriend={handleSearchFriend}
      clearFriendProfile={clearFriendProfile}
      openAddFriend={guardedOpenAddFriend}
      handleBackFromAddFriend={handleBackFromAddFriend}
      handleAcceptFriend={handleAcceptFriend}
      handleCancelFriendRequest={handleCancelFriendRequest}
      handleRemoveFriend={handleRemoveFriend}
      pkMatches={pkMatches}
      pkMatchId={pkMatchId}
      pkResultMatchId={pkResultMatchId}
      pkRequestBusy={pkRequestBusy}
      pkBusy={throwBusy}
      points={pointsShop.points}
      pointsItems={pointsShop.items}
      pointsCosts={pointsShop.costs}
      pointsToday={pointsShop.today}
      pointsRedeeming={pointsShop.redeeming}
      handleRedeemShopItem={pointsShop.redeem}
      throwBusy={throwBusy}
      throwCounts={throwCountsByFriend}
      handleStartPk={handleStartPk}
      handleCancelPk={handleCancelPk}
      handleOpenPk={handleOpenPk}
      handleAcceptPk={handleAcceptPk}
      handleDeclinePk={handleDeclinePk}
      handleOpenPkHistory={handleOpenPkHistory}
      handleDeletePkMatch={handleDeletePkMatch}
      handleOpenPkExercisePicker={handleOpenPkExercisePicker}
      handleBackFromPkHistory={handleBackFromPkHistory}
      handleOpenPkResultFromHistory={handleOpenPkResultFromHistory}
      handleBackFromPk={handleBackFromPk}
      handleStartPkSession={handleStartPkSession}
      handleResumePkSession={handleResumePkSession}
      handleOpenPkResult={handleOpenPkResult}
      handleDonePkResult={handleDonePkResult}
      pkPick={Boolean(pkPick)}
      handleThrowTo={handleThrowTo}
      invalidFinishIds={invalidFinishIds}
      handleLogSet={handleLogSet}
      handleUpdateSet={handleUpdateSet}
      handleDeleteSet={handleDeleteSet}
      handleFinishSession={handleFinishSession}
      guardedBackFromSession={guardedBackFromSession}
      summarySession={summarySession}
      summaryList={summaryList}
      exercises={exercises}
      allSessions={allSessions}
      handleDoneSummary={handleDoneSummary}
      historyList={historyList}
      historySessions={historySessions}
      handleBackFromHistory={handleBackFromHistory}
      handleOpenHistorySummary={handleOpenHistorySummary}
      handleDeleteHistorySession={handleDeleteHistorySession}
      handleClearHistorySessions={handleClearHistorySessions}
      setHistorySessions={setHistorySessions}
      setHistoryList={setHistoryList}
      setHistorySummaryList={setHistorySummaryList}
      setView={setView}
      navigateBack={navigateBack}
      historySummarySession={historySummarySession}
      historySummaryList={historySummaryList}
      historyReturnView={historyReturnView}
      handleBackFromHistorySummary={handleBackFromHistorySummary}
      workoutLists={workoutLists}
      recovery={recovery}
      recoveryLoading={recoveryLoading}
      startingSession={startingSession}
      handleRemoveList={handleRemoveList}
      handleOpenFromWorkout={handleOpenFromWorkout}
      handleCreateList={handleCreateList}
      handleRenameList={handleRenameList}
      handleEditWorkout={handleEditWorkout}
      handleEditAddExercise={handleEditAddExercise}
      handleStartSession={handleStartSession}
      handleShowHistory={handleShowHistory}
      handleSelectMuscle={handleSelectMuscle}
      authenticated={authenticated}
      setQuestionnaireReturnView={setQuestionnaireReturnView}
      setSelectedExercise={setSelectedExercise}
      setPlannerTab={setPlannerTab}
      journalSessions={journalSessions}
      exerciseTotal={exerciseTotal}
      journalFilterListId={journalFilterListId}
      setJournalFilterListId={setJournalFilterListId}
      journalDateKey={journalDateKey}
      setJournalDateKey={setJournalDateKey}
      handleOpenJournalSession={handleOpenJournalSession}
      handleShowAllHistory={handleShowAllHistory}
      handleOpenPersonalRecords={handleOpenPersonalRecords}
      handleOpenStreak={handleOpenStreak}
      journalLoading={journalLoading}
      weighIns={weighIns}
      savingWeighIn={savingWeighIn}
      handleLogWeighIn={handleLogWeighIn}
      handleDeleteWeighIn={handleDeleteWeighIn}
      handleSetTargetWeight={handleSetTargetWeight}
      handleOpenPersonalRecordsSession={handleOpenPersonalRecordsSession}
      streakSnapshot={streakSnapshot}
      streakReturnView={streakReturnView}
      handleDoneStreak={handleDoneStreak}
      theme={theme}
      handlePickTheme={handlePickTheme}
      handleUpdateProfile={handleUpdateProfile}
      handleDeleteAccount={handleDeleteAccount}
      handleLogout={handleLogout}
      savingQuestionnaire={savingQuestionnaire}
      handleUpdateQuestionnaire={handleUpdateQuestionnaire}
      questionnaireReturnView={questionnaireReturnView}
      searchQuery={searchQuery}
      searching={searching}
      handleSearchChange={handleSearchChange}
      setSearchQuery={setSearchQuery}
      homeInactiveReaction={homeInactiveReaction}
      handleStartFirstScheduledWorkout={handleStartFirstScheduledWorkout}
      plannerTab={plannerTab}
      searchResults={searchResults}
      selectedTarget={selectedTarget}
      selectedCategory={selectedCategory}
      focusSearchOnNextPlanner={focusSearchOnNextPlanner}
      clearFocusOnNextPlanner={clearFocusOnNextPlanner}
      pendingAddExerciseIds={pendingAddExerciseIds}
      hierarchy={hierarchy}
      selected={selected}
      recentRows={recentRows}
      recentLoading={recentLoading}
      handleSelectExercise={handleSelectExercise}
      handleCardSave={pkPick ? handleSavePkPick : handleCardSave}
      handleSelectCategory={handleSelectCategory}
      handleSelectTarget={handleSelectTarget}
      handleSelectEquipment={handleSelectEquipment}
      handleAddPreset={handleAddPreset}
      setRecentRequested={setRecentRequested}
      sortAlpha={sortAlpha}
      sortByDifficulty={sortByDifficulty}
      setSortAlpha={setSortAlpha}
      setSortByDifficulty={setSortByDifficulty}
    />
    </PagePush>
    </SwipeTabs>
  )

  const overlays = (
    <>
      {saveTarget && authenticated && (
        <SavePanel
          exercise={saveTarget}
          workoutLists={workoutLists}
          onAddToList={handleAddToList}
          onCreateList={handleCreateListFromSave}
          onRenameList={handleRenameList}
          onClose={() => setSaveTarget(null)}
        />
      )}
      {showCustomForm && authenticated && (
        <CustomExerciseForm
          hierarchy={hierarchy}
          equipments={equipments}
          onCreate={handleCreateExercise}
          onClose={handleCloseCustomForm}
        />
      )}
      {editingList && !pendingAddList && (
        <EditWorkoutView
          list={editingList}
          onClose={handleCloseEditWorkout}
          onAddExercise={handleEditAddExercise}
          onCreateCustom={handleOpenCustomInEdit}
          onRemoveExercise={handleRemoveExercise}
          onUpdateSettings={handleUpdateWorkoutSettings}
          onReorderExercises={handleReorderExercises}
          onRenameList={handleRenameList}
          onRemoveList={handleRemoveList}
          effortScale={user?.effortScale || "rir"}
        />
      )}
      {throwBatch && authenticated ? (
        <ThrowHitOverlay
          key={throwBatch.itemIds.join("|")}
          batch={throwBatch}
          onDone={dismissThrow}
        />
      ) : null}
      <Toast toast={toast} />
      <LeavePrompt
        open={leavePromptOpen}
        onStay={stay}
        onLeave={leave}
        reaction={leaveReaction}
        postFinish={postFinishGuard && !hasActiveSession}
      />
    </>
  )

  return (
    <AppShell
      header={(
        <AppHeader
          view={activeView}
          historyReturnView={historyReturnView}
          authenticated={authenticated}
          userName={user?.name?.trim() || "user"}
          theme={theme}
          onGoHome={guardedGoHome}
          onNavigate={guardedNavigate}
          onLogin={guardedLogin}
          onOpenAccount={guardedOpenAccount}
          onOpenFriends={guardedOpenFriends}
          onOpenShop={guardedOpenShop}
          hasAlert={hasSocialAlert}
          onToggleTheme={handleToggleTheme}
        />
      )}
      body={body}
      tabBar={(
        <MobileTabBar active={tabId} onNavigate={guardedTabNavigate} />
      )}
      overlays={overlays}
      error={error}
      onDismissError={clearError}
      dismissErrorLabel={t("common.dismissError")}
    />
  )
}
