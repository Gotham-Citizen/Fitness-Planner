// React
import { useCallback, useMemo, useState } from "react"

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
  useHistoryActions,
  useJournalScroll,
  useLeaveGuard,
  useListExercises,
  useMemeQueue,
  useSessionActions,
  useSessionData,
  useSessionMutations,
  useThemeFavicon,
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
  PickBanner,
  SavePanel,
} from "../components/index.js"
import { AppView } from "./AppView/AppView.jsx"

// Utils
import { logout } from "../lib/index.js"
import { todayKeyLocal } from "../lib/journal.js"
import { buildQuitReaction } from "../lib/memes.js"
import { exerciseName } from "../lib/muscles.js"
import { clearStoredLanguage, normalizeLang } from "../utils/index.js"

// Styles
import "./App.css"

// Constants
const PROTECTED_VIEWS = [
  "workouts", "journal", "balance", "structural-balance", "session", "summary",
  "history", "history-summary", "workout-history", "account", "timer-alerts",
  "questionnaire", "plan-schedule", "personal-records", "streak",
]
const AUTH_REQUIRED_NAV = ["workouts", "journal", "balance"]
const JOURNAL_TAB_VIEWS = ["journal", "personal-records", "workout-history"]
const WORKOUT_TAB_VIEWS = ["workouts", "session", "summary", "history", "history-summary"]
const BALANCE_TAB_VIEWS = ["balance", "structural-balance"]
const JOURNAL_RETURN_VIEWS = ["journal", "personal-records", "workout-history"]

export const App = () => {
  // Params
  const { t, i18n } = useTranslation()
  const { current: memeReaction, enqueue: enqueueMeme, dismiss: dismissMeme, clear: clearMeme } = useMemeQueue()
  const { error, showError, clearError } = useTransientError()
  const { theme, handlePickTheme, handleToggleTheme } = useAppTheme()
  // Declared after the theme effect so the CSS variables already resolve to
  // the new palette when the favicon SVG is generated.
  useThemeFavicon(theme)
  const { authLoaded, user, setUser, authenticated } = useAuthBootstrap()
  useAppLanguage({ user, i18n })

  // State
  const [view, setView] = useState("home")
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

  // Actions — navigation helpers are plain closures shared with feature hooks.
  // Every entry into the planner that means "browse movements" resets the tab;
  // only the Browse programs button opens the Programs tab directly.
  const openPlannerExercises = () => {
    setPlannerTab("exercises")
    setView("planner")
  }
  const goLogin = () => {
    setAuthMode("login")
    setSelectedExercise(null)
    setView("auth")
  }
  const goHome = () => {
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
      goLogin()
    }
  }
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
    nudgeStartedRef,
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
    nudgeStartedRef,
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

  // Leave guard covers the active session and the post-workout results flow
  // (meme reactions → summary → streak). Called before the early return for
  // !authLoaded (Rules of Hooks) and after handleBackFromSession is defined.
  const hasActiveSession = view === "session" && Boolean(activeSession?.id)
  const leaveGuardActive = hasActiveSession || postFinishGuard
  const handleGuardBack = hasActiveSession
    ? handleBackFromSession
    : () => { clearMeme(); setPostFinishGuard(false); setView("journal") }
  const { requestLeave, leavePromptOpen, stay, leave } = useLeaveGuard(leaveGuardActive, handleGuardBack)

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
          <main className="app-main" id="main-content">
            <section className="loading">
              <span className="spinner" aria-hidden="true"></span> {t("nav.loading")}
            </section>
          </main>
        </div>
      </div>
    )
  }

  const showAuthGate = !authenticated && (view === "auth" || PROTECTED_VIEWS.includes(view))

  const handleSearchChange = (value) => {
    setSearchQuery(value)
    if (view === "home" && value.trim() !== "") {
      openPlannerExercises()
      setFocusSearchOnNextPlanner(true)
    }
  }

  const handleNavigate = (next) => {
    if (AUTH_REQUIRED_NAV.includes(next)) requireAuthOrGo(next)
    else { setView(next); setSelectedExercise(null) }
  }

  const handleTabNavigate = (tab) => {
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
  const guardedNavigate = (next) => requestLeave(guardedAction(() => handleNavigate(next)))
  const guardedGoHome = () => requestLeave(guardedAction(goHome))
  const guardedLogin = () => requestLeave(guardedAction(goLogin))
  const guardedOpenAccount = () =>
    requestLeave(guardedAction(() => { setView("account"); setSelectedExercise(null) }))
  const guardedBackFromSession = () => requestLeave(guardedAction(handleBackFromSession))

  const streakTab = streakReturnView === "journal" ? "journal" : "workouts"
  const tabId = view === "home" ? "home"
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

  const body = (
    <AppView
      banner={banner}
      showAuthGate={showAuthGate}
      authMode={authMode}
      handleAuth={handleAuth}
      goHome={goHome}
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
      view={view}
      activeSession={activeSession}
      activeSessionList={activeSessionList}
      librarySidebar={librarySidebar}
      user={user}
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
      handleCardSave={handleCardSave}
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
        />
      )}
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
          view={view}
          historyReturnView={historyReturnView}
          authenticated={authenticated}
          userName={user?.name?.trim() || "user"}
          theme={theme}
          onGoHome={guardedGoHome}
          onNavigate={guardedNavigate}
          onLogin={guardedLogin}
          onOpenAccount={guardedOpenAccount}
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
