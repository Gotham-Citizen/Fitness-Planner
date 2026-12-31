// React
import { useEffect } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import {
  useAppLanguage,
  useAppTheme,
  useAuthBootstrap,
  useMemeQueue,
  useThemeFavicon,
  useToast,
  useTransientError,
} from "../hooks/index"

import { AppHeader, AppShell, MobileTabBar, PagePush, SwipeTabs } from "../components/index"
// Components
import { AppOverlays } from "./AppOverlays"
import { AppView } from "./AppView/AppView"
import { buildAppViewProps } from "./appViewProps"
import { SOFT_SWIPE_PAIRS, SWIPE_TAB_ORDER } from "./appViews"
import { LoadingScreen } from "./LoadingScreen"
import { useAppFlows } from "./useAppFlows"
import { useAppRuntime } from "./useAppRuntime"

// Utils
import { updateProfile } from "../lib/index"

// Styles
import "./App.css"

/**
 * Composition root. All wiring lives in `useAppRuntime` (state and data hooks)
 * and `useAppFlows` (session/social flows, leave guard, routing); this file
 * only decides the shell layout and the loading state.
 */
export const App = () => {
  // Params
  const { t, i18n } = useTranslation()
  const { current: memeReaction, enqueue: enqueueMeme, dismiss: dismissMeme, clear: clearMeme } = useMemeQueue()
  const { error, showError, clearError } = useTransientError()
  const { toast, showToast } = useToast()
  const { theme, handlePickTheme } = useAppTheme()
  // Declared after the theme effect so the CSS variables already resolve to
  // the new palette when the favicon SVG is generated.
  useThemeFavicon(theme)
  const { authLoaded, user, setUser, authenticated } = useAuthBootstrap()
  useAppLanguage({ user, i18n })

  const runtime = useAppRuntime({
    t,
    i18n,
    user,
    setUser,
    authenticated,
    authLoaded,
    showError,
    showToast,
    clearMeme,
  })

  const flows = useAppFlows({
    runtime,
    t,
    user,
    authenticated,
    memeReaction,
    enqueueMeme,
    clearMeme,
    showError,
    showToast,
  })

  const { ui, sessionUi, socialState, catalog, workout, nav, socialData, account, handleLogout } = runtime
  const { flow, pkFlow, social, guards, routing, leaveReaction, hasActiveSession, leavePromptOpen, stay, leave } = flows

  // The palette lives in localStorage, but the monthly report email is rendered
  // on the server, so mirror the active theme onto the account. Best-effort: a
  // failed write only means the next email keeps the previous palette.
  useEffect(() => {
    if (!authenticated || !user) return
    if ((user.theme || "dark") === theme) return
    updateProfile({ theme }).catch(() => {})
  }, [authenticated, user, theme])

  if (!authLoaded) {
    return (
      <div className="app">
        <div className="app-body">
          <LoadingScreen label={t("nav.loading")} />
        </div>
      </div>
    )
  }

  const { viewProps } = buildAppViewProps({
    t,
    i18n,
    user,
    authenticated,
    theme,
    handlePickTheme,
    handleLogout,
    activeSession: sessionUi.activeSession,
    activeSessionList: sessionUi.activeSessionList,
    memeReaction,
    dismissMeme,
    ui,
    nav,
    guards,
    routing,
    catalog,
    lists: workout.lists,
    mutations: workout.mutations,
    sessionUi,
    sessionData: workout.sessionData,
    weighInsData: workout.weighIns,
    history: flow.history,
    session: flow.session,
    listActions: flow.listActions,
    exerciseCrud: flow.exerciseCrud,
    account,
    showError,
    friendsData: socialData,
    socialFlow: social,
    socialState,
    shop: socialData.shop,
    pkFlow,
  })

  const body = (
    <SwipeTabs
      enabled={routing.swipeTabsEnabled}
      // The gate has no back snapshot for PagePush, so the whole width belongs
      // to the page turn there.
      backEdge={routing.canSwipeBack && !routing.showAuthGate}
      tabs={SWIPE_TAB_ORDER}
      activeIndex={routing.swipeTabIndex}
      softPairs={SOFT_SWIPE_PAIRS}
      onNavigate={guards.guardedSwipeNavigate}
    >
      <PagePush
        pageKey={routing.pageTransition.key}
        depth={routing.pageTransition.depth}
        directionHint={routing.pageTransition.direction}
        morph={routing.pageTransition.morph === true}
        canGoBack={routing.canSwipeBack}
        onBack={routing.handleSwipeBack}
      >
        <AppView {...viewProps} />
      </PagePush>
    </SwipeTabs>
  )

  const overlays = (
    <AppOverlays
      saveTarget={sessionUi.saveTarget}
      setSaveTarget={sessionUi.setSaveTarget}
      workoutLists={workout.lists.workoutLists}
      handleAddToList={flow.listActions.handleAddToList}
      handleCreateListFromSave={workout.lists.handleCreateListFromSave}
      handleRenameList={workout.lists.handleRenameList}
      authenticated={authenticated}
      showCustomForm={flow.exerciseCrud.showCustomForm}
      hierarchy={catalog.hierarchy}
      equipments={catalog.equipments}
      handleCreateExercise={flow.exerciseCrud.handleCreateExercise}
      handleCloseCustomForm={flow.exerciseCrud.handleCloseCustomForm}
      editingList={workout.lists.editingList}
      pendingAddList={flow.listActions.pendingAddList}
      handleCloseEditWorkout={flow.listActions.handleCloseEditWorkout}
      handleEditAddExercise={flow.listActions.handleEditAddExercise}
      handleOpenCustomInEdit={flow.exerciseCrud.handleOpenCustomInEdit}
      handleRemoveExercise={flow.listActions.handleRemoveExercise}
      handleUpdateWorkoutSettings={flow.listActions.handleUpdateWorkoutSettings}
      handleReorderExercises={flow.listActions.handleReorderExercises}
      handleRemoveList={workout.lists.handleRemoveList}
      user={user}
      throwBatch={socialData.throwInbox.throwBatch}
      dismissThrow={socialData.throwInbox.dismiss}
      toast={toast}
      leavePromptOpen={leavePromptOpen}
      stay={stay}
      leave={leave}
      leaveReaction={leaveReaction}
      postFinishGuard={sessionUi.postFinishGuard}
      hasActiveSession={hasActiveSession}
    />
  )

  return (
    <AppShell
      header={(
        <AppHeader
          view={ui.activeView}
          historyReturnView={flow.history.historyReturnView}
          authenticated={authenticated}
          showAuthGate={routing.showAuthGate}
          userName={user?.name?.trim() || "user"}
          onGoHome={guards.guardedGoHome}
          onNavigate={guards.guardedNavigate}
          onLogin={guards.guardedLogin}
          onOpenAccount={guards.guardedOpenAccount}
          onOpenFriends={guards.guardedOpenFriends}
          onOpenShop={guards.guardedOpenShop}
          hasAlert={social.hasSocialAlert}
        />
      )}
      body={body}
      tabBar={(
        <MobileTabBar active={routing.tabId} onNavigate={guards.guardedTabNavigate} />
      )}
      overlays={overlays}
      error={error}
      onDismissError={clearError}
      dismissErrorLabel={t("common.dismissError")}
    />
  )
}
