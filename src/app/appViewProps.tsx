// Components
import type { ShowError, Translate } from "../hooks/types"
import type { useAccountActions } from "../hooks/useAccountActions"
import type { MemeReaction } from "../hooks/useMemeQueue"
import type { usePoints } from "../hooks/usePoints"

import { ExerciseLibrary, PickBanner } from "../components/index"
import type { useAppNavigation } from "./useAppNavigation"
import type { useAppRouting } from "./useAppRouting"
import type { useAppUiState } from "./useAppUiState"
import type { useCatalog } from "./useCatalog"
import type { useGuardedNavigation } from "./useGuardedNavigation"
import type { usePkFlow } from "./usePkFlow"
import type { useSessionFlow } from "./useSessionFlow"
import type { useSessionUiState } from "./useSessionUiState"
import type { useSocialData } from "./useSocialData"
import type { useSocialFlow } from "./useSocialFlow"
import type { useSocialState } from "./useSocialState"
import type { useWorkoutData } from "./useWorkoutData"

// Utils
import { exerciseName } from "../lib/muscles"
import { normalizeLang } from "../utils/index"

import type { User } from "../types/user"
import type { Session, WorkoutList } from "../types/workout"

/** The shell state and callbacks the view list is built from. */
export type BuildAppViewPropsArgs = {
  t: Translate
  i18n: { language: string }
  user: User | null
  authenticated: boolean
  theme: string
  handlePickTheme: (next: string) => void
  handleLogout: () => void
  activeSession: Session | null
  activeSessionList: WorkoutList | null
  memeReaction: MemeReaction | null
  dismissMeme: () => void
  ui: ReturnType<typeof useAppUiState>
  nav: ReturnType<typeof useAppNavigation>
  guards: ReturnType<typeof useGuardedNavigation>
  routing: ReturnType<typeof useAppRouting>
  catalog: ReturnType<typeof useCatalog>
  lists: ReturnType<typeof useWorkoutData>["lists"]
  mutations: ReturnType<typeof useWorkoutData>["mutations"]
  sessionUi: ReturnType<typeof useSessionUiState>
  sessionData: ReturnType<typeof useWorkoutData>["sessionData"]
  weighInsData: ReturnType<typeof useWorkoutData>["weighIns"]
  history: ReturnType<typeof useSessionFlow>["history"]
  session: ReturnType<typeof useSessionFlow>["session"]
  listActions: ReturnType<typeof useSessionFlow>["listActions"]
  exerciseCrud: ReturnType<typeof useSessionFlow>["exerciseCrud"]
  account: ReturnType<typeof useAccountActions>
  /** Surfaces a user-facing error banner; pages that own their own fetch need it. */
  showError: ShowError
  friendsData: ReturnType<typeof useSocialData>
  socialFlow: ReturnType<typeof useSocialFlow>
  socialState: ReturnType<typeof useSocialState>
  shop: ReturnType<typeof usePoints>
  pkFlow: ReturnType<typeof usePkFlow>
}

/**
 * Maps the controller state onto the two shell fragments and the AppView prop
 * list. Kept as a plain function (not a hook) so App stays a wiring file and
 * the one place where prop names are decided is here.
 */
export const buildAppViewProps = ({
  showError,
  t,
  i18n,
  user,
  authenticated,
  theme,
  handlePickTheme,
  handleLogout,
  activeSession,
  activeSessionList,
  memeReaction,
  dismissMeme,
  ui,
  nav,
  guards,
  routing,
  catalog,
  lists,
  mutations,
  sessionUi,
  sessionData,
  weighInsData,
  history,
  session,
  listActions,
  exerciseCrud,
  account,
  friendsData,
  socialFlow,
  socialState,
  shop,
  pkFlow,
}: BuildAppViewPropsArgs) => {
  const { exercises, selected, selectedExercise, searchQuery, searching, searchResults, hierarchy, selectedTarget, selectedCategory } = catalog
  const { workoutLists, handleCreateList, handleRenameList, handleRemoveList } = lists
  const { handleLogSet, handleUpdateSet, handleDeleteSet } = mutations
  const { invalidFinishIds, recovery, recoveryLoading, recentRows, recentLoading, allSessions, journalSessions, journalLoading, exerciseTotal, inactiveNudge } = sessionData
  const { weighIns, savingWeighIn, handleLogWeighIn, handleDeleteWeighIn, handleSetTargetWeight } = weighInsData
  const { historySessions, historyList, historySummarySession, historySummaryList, historyReturnView, handleShowHistory, handleShowAllHistory, handleOpenJournalSession, handleOpenPersonalRecords, handleOpenStreak, handleDoneStreak, handleOpenPersonalRecordsSession, handleBackFromHistory, handleOpenHistorySummary, handleBackFromHistorySummary, handleDeleteHistorySession, handleClearHistorySessions } = history
  const { startingSession, summarySession, summaryList, handleStartSession, handleStartFirstScheduledWorkout, handleFinishSession, handleDoneSummary } = session
  const { pendingAddList, lastAdded, pendingAddExerciseIds, handleEditWorkout, handleEditAddExercise, handleSaveDirect, handleCardSave, handleCancelAddExercise, handleFinishAddExercise } = listActions
  const { handleUpdateExercise, handleDeleteExercise } = exerciseCrud
  const { authMode, handleAuth, savingQuestionnaire, handleUpdateProfile, handleDeleteAccount, handleUpdateQuestionnaire, questionnaireReturnView, setQuestionnaireReturnView } = account
  // `friends` is the friends state itself; the flags come from the loader that
  // owns it, so the page can show its spinner and busy states.
  const { friends } = friendsData
  const friendsLoading = friends.loading
  const friendsBusy = friends.busy
  const friendsSearching = friends.searching
  const { friendProfile, handleAddFriend, handleSearchFriend, clearFriendProfile, handleAcceptFriend, handleCancelFriendRequest, handleRemoveFriend, throwCountsByFriend, handleThrowTo } = socialFlow
  const { pkMatchId, pkResultMatchId, pkPick, throwBusy } = socialState

  const banner = pendingAddList ? (
    <PickBanner
      listName={pendingAddList.name}
      addedExerciseName={lastAdded?.exercise
        ? exerciseName(lastAdded.exercise, normalizeLang(i18n.language))
        : null}
      onDone={handleFinishAddExercise}
      onCancel={handleCancelAddExercise}
    />
  ) : null

  const librarySidebar = exercises && !routing.showAuthGate ? (
    <ExerciseLibrary
      hierarchy={hierarchy}
      exercises={exercises}
      selectedCategory={selected?.category || null}
      selectedTarget={selected?.target || null}
      onSelectCategory={catalog.handleSelectCategory}
      onSelectTarget={catalog.handleSelectTarget}
      onSelectEquipment={catalog.handleSelectEquipment}
      recentTouched={recentRows.touched}
      recentUnexplored={recentRows.unexplored}
      recentLoading={recentLoading}
      onRequestRecent={() => sessionUi.setRecentRequested(true)}
      sortByAlpha={catalog.sortAlpha}
      sortByDifficulty={catalog.sortByDifficulty}
      showMuscleBubbles={user?.showMuscleBubbles ?? 1}
    />
  ) : null

  const homeInactiveReaction = inactiveNudge && inactiveNudge.userId === user?.id ? inactiveNudge.reaction : null

  const viewProps = {
    banner,
    showAuthGate: routing.showAuthGate,
    authMode,
    handleAuth,
    goHome: guards.guardedGoHome,
    goLogin: guards.guardedLogin,
    memeReaction,
    dismissMeme,
    selectedExercise,
    language: i18n.language,
    handleCloseDetail: catalog.handleCloseDetail,
    pendingAddList,
    handleSaveDirect,
    setSaveTarget: sessionUi.setSaveTarget,
    handleUpdateExercise,
    handleDeleteExercise,
    t,
    view: ui.activeView,
    activeSession,
    activeSessionList,
    librarySidebar,
    user,
    friends,
    friendsLoading,
    friendsBusy,
    friendProfile,
    friendsSearching,
    handleAddFriend,
    handleSearchFriend,
    clearFriendProfile,
    openAddFriend: guards.guardedOpenAddFriend,
    handleBackFromAddFriend: guards.guardedBackFromAddFriend,
    handleAcceptFriend,
    handleCancelFriendRequest,
    handleRemoveFriend,
    pkMatches: friendsData.pk.matches,
    pkMatchId,
    pkResultMatchId,
    pkRequestBusy: friendsData.pk.busy,
    pkBusy: throwBusy,
    points: shop.points,
    pointsItems: shop.items,
    pointsCosts: shop.costs,
    pointsToday: shop.today,
    pointsRedeeming: shop.redeeming,
    handleRedeemShopItem: shop.redeem,
    throwBusy,
    throwCounts: throwCountsByFriend,
    handleStartPk: pkFlow.handleStartPk,
    handleCancelPk: pkFlow.handleCancelPk,
    handleOpenPk: pkFlow.handleOpenPk,
    handleAcceptPk: pkFlow.handleAcceptPk,
    handleDeclinePk: pkFlow.handleDeclinePk,
    handleOpenPkHistory: pkFlow.handleOpenPkHistory,
    handleDeletePkMatch: pkFlow.handleDeletePkMatch,
    handleOpenPkExercisePicker: pkFlow.handleOpenPkExercisePicker,
    handleBackFromPkHistory: pkFlow.handleBackFromPkHistory,
    handleOpenPkResultFromHistory: pkFlow.handleOpenPkResultFromHistory,
    handleBackFromPk: pkFlow.handleBackFromPk,
    handleStartPkSession: pkFlow.handleStartPkSession,
    handleResumePkSession: pkFlow.handleResumePkSession,
    handleOpenPkResult: pkFlow.handleOpenPkResult,
    handleDonePkResult: pkFlow.handleDonePkResult,
    pkPick: Boolean(pkPick),
    handleThrowTo,
    invalidFinishIds,
    handleLogSet,
    handleUpdateSet,
    handleDeleteSet,
    handleFinishSession,
    guardedBackFromSession: guards.guardedBackFromSession,
    summarySession,
    summaryList,
    exercises,
    allSessions,
    handleDoneSummary,
    historyList,
    historySessions,
    handleBackFromHistory,
    handleOpenHistorySummary,
    handleDeleteHistorySession,
    handleClearHistorySessions,
    setHistorySessions: history.setHistorySessions,
    setHistoryList: history.setHistoryList,
    setHistorySummaryList: history.setHistorySummaryList,
    setView: ui.setView,
    navigateBack: nav.navigateBack,
    historySummarySession,
    historySummaryList,
    historyReturnView,
    handleBackFromHistorySummary,
    workoutLists,
    recovery,
    recoveryLoading,
    startingSession,
    handleRemoveList,
    handleOpenFromWorkout: catalog.handleOpenFromWorkout,
    handleCreateList,
    handleRenameList,
    handleEditWorkout,
    handleEditAddExercise,
    handleStartSession,
    handleShowHistory,
    handleSelectMuscle: catalog.handleSelectMuscle,
    authenticated,
    setQuestionnaireReturnView,
    setSelectedExercise: catalog.setSelectedExercise,
    setPlannerTab: ui.setPlannerTab,
    journalSessions,
    exerciseTotal,
    journalFilterListId: ui.journalFilterListId,
    setJournalFilterListId: ui.setJournalFilterListId,
    journalDateKey: ui.journalDateKey,
    setJournalDateKey: ui.setJournalDateKey,
    handleOpenJournalSession,
    handleShowAllHistory,
    handleOpenPersonalRecords,
    handleOpenStreak,
    journalLoading,
    weighIns,
    savingWeighIn,
    handleLogWeighIn,
    handleDeleteWeighIn,
    handleSetTargetWeight,
    handleOpenPersonalRecordsSession,
    streakSnapshot: sessionUi.streakSnapshot,
    streakReturnView: sessionUi.streakReturnView,
    handleDoneStreak,
    theme,
    handlePickTheme,
    handleUpdateProfile,
    handleDeleteAccount,
    handleLogout,
    savingQuestionnaire,
    handleUpdateQuestionnaire,
    questionnaireReturnView,
    searchQuery,
    searching,
    handleSearchChange: nav.handleSearchChange,
    setSearchQuery: catalog.setSearchQuery,
    homeInactiveReaction,
    handleStartFirstScheduledWorkout,
    plannerTab: ui.plannerTab,
    searchResults,
    selectedTarget,
    selectedCategory,
    focusSearchOnNextPlanner: ui.focusSearchOnNextPlanner,
    clearFocusOnNextPlanner: ui.clearFocusOnNextPlanner,
    pendingAddExerciseIds,
    hierarchy,
    selected,
    recentRows,
    recentLoading,
    handleSelectExercise: catalog.handleSelectExercise,
    handleCardSave,
    handleSelectCategory: catalog.handleSelectCategory,
    handleSelectTarget: catalog.handleSelectTarget,
    handleSelectEquipment: catalog.handleSelectEquipment,
    showError,
    handleAddPreset: lists.handleAddPreset,
    setRecentRequested: sessionUi.setRecentRequested,
    sortAlpha: catalog.sortAlpha,
    sortByDifficulty: catalog.sortByDifficulty,
    setSortAlpha: catalog.setSortAlpha,
    setSortByDifficulty: catalog.setSortByDifficulty,
  }

  return { viewProps, banner, librarySidebar, homeInactiveReaction }
}

/**
 * The full prop bag the shell hands the rendered view (and the pages that
 * take the whole bag rather than a hand-picked subset).
 */
export type AppViewProps = ReturnType<typeof buildAppViewProps>["viewProps"]
