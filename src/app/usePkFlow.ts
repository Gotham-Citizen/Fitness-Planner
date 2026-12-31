// Utils
import type { AppView, SessionSetter, Setter, ShowError, Translate, ViewSetter } from "../hooks/index"

import type { PlannerTab } from "./useAppUiState"
import type { StreakSnapshot } from "./useSessionUiState"

import { keyVariants, proposePkExercise, readyPkMatch } from "../lib/index"

import type { Exercise, PkMatch, Session, WorkoutList } from "../types/index"

/** The slots a PK session needs to open the normal workout screen. */
export type PkSessionOpen = {
  match?: PkMatch | null
  session?: Session | null
  list?: WorkoutList | null
}

/** Everything the PK flow reads from the shell. */
export type PkFlowArgs = {
  pkMatchId: string | null
  setPkMatchId: Setter<string | null>
  pkResultMatchId: string | null
  setPkResultMatchId: Setter<string | null>
  pkResultReturnView: AppView
  setPkResultReturnView: Setter<AppView>
  setPkSessionId: Setter<string | null>
  pkPick: { matchId: string; addedIds?: string[] } | null
  setPkPick: Setter<{ matchId: string; addedIds?: string[] } | null>
  startPk: (friendId: string) => Promise<PkMatch | null>
  cancelPk: (matchId: string) => Promise<unknown>
  removePkMatch: (matchId: string) => Promise<unknown>
  respondPk: (matchId: string, accept: boolean) => Promise<PkMatch | null>
  refreshPkMatches: () => Promise<PkMatch[]>
  setActiveSession: SessionSetter
  setActiveSessionList: Setter<WorkoutList | null>
  setView: ViewSetter
  setSelectedExercise: Setter<Exercise | null>
  setPlannerTab: Setter<PlannerTab>
  setPostFinishGuard: Setter<boolean>
  setStreakSnapshot: (snapshot: StreakSnapshot) => void
  showError: ShowError
  translate: Translate
}

/**
 * PK match flow: starting, resuming, proposing exercises, reviewing results
 * and the history screen. A finished match boots the normal summary, so this
 * hook writes the session slots as well as the PK ids.
 */
export const usePkFlow = ({
  pkMatchId,
  setPkMatchId,
  pkResultMatchId,
  setPkResultMatchId,
  pkResultReturnView,
  setPkResultReturnView,
  setPkSessionId,
  pkPick,
  setPkPick,
  startPk,
  cancelPk,
  removePkMatch,
  respondPk,
  refreshPkMatches,
  setActiveSession,
  setActiveSessionList,
  setView,
  setSelectedExercise,
  setPlannerTab,
  setPostFinishGuard,
  setStreakSnapshot,
  showError,
  translate,
}: PkFlowArgs) => {
  const handleStartPk = async (friend: { id: string } | null | undefined) => {
    if (!friend?.id) return
    const found = await startPk(friend.id)
    if (found?.id) {
      setPkMatchId(found.id)
      setView("pk")
    }
  }
  const handleOpenPk = (matchId: string) => {
    setPkMatchId(matchId)
    setView("pk")
  }
  // Choosing a PK's exercises opens the normal planner browser; tapping a
  // card's add button proposes that movement and goes straight back to the PK.
  const handleOpenPkExercisePicker = (matchId: string, addedIds?: string[]) => {
    setPkPick(addedIds?.length ? { matchId, addedIds } : { matchId })
    setPlannerTab("exercises")
    setSelectedExercise(null)
    setView("planner")
  }
  const handleSavePkPick = async (exercise: Exercise | null | undefined) => {
    const matchId = pkPick?.matchId
    if (!matchId || !exercise?.id) return
    // Already proposed or approved in this match: explain it and stay on the
    // page the user is on (usually the search results).
    const exerciseKeys = keyVariants(exercise.id).map(String)
    const alreadyAdded = (pkPick?.addedIds ?? []).some((id) =>
      keyVariants(id).map(String).some((key) => exerciseKeys.includes(key)),
    )
    if (alreadyAdded) {
      showError(translate("pk.proposeExists"))
      setSelectedExercise(null)
      return
    }
    try {
      await proposePkExercise(matchId, exercise.id)
    } catch (err) {
      console.error(err)
      if (err?.code === "PK_CONFLICT") {
        // The exercise is already proposed in this match: explain it and stay
        // on the planner so the user can pick another movement.
        showError(translate("pk.proposeExists"))
        setSelectedExercise(null)
        return
      }
      showError(translate("pk.proposeError"))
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
  const enterPkSession = (match: PkMatch | null | undefined, session: Session | null | undefined, list: WorkoutList | null | undefined) => {
    if (!session?.id || !list?.id) return
    setPkResultMatchId(match?.id || pkMatchId)
    setPkSessionId(session.id)
    setActiveSession(session)
    setActiveSessionList(list)
    setView("session")
  }
  const handleStartPkSession = ({ match, session, list }: PkSessionOpen) => enterPkSession(match, session, list)
  const handleResumePkSession = async (match: PkMatch) => {
    try {
      const data = await readyPkMatch(match.id)
      enterPkSession(data?.match || match, data?.session, data?.list)
    } catch (err) {
      console.error(err)
      showError(translate("pk.readyError"))
    }
  }
  const handleOpenPkResult = (matchId: string) => {
    setPkResultReturnView("workouts")
    setPkResultMatchId(matchId)
    setView("pk-result")
  }
  const handleOpenPkResultFromHistory = (matchId: string) => {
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
  const handleCancelPk = (matchId: string) => {
    cancelPk(matchId).catch(() => {})
  }
  // An invitation is answered without leaving the Friends screen; accepting
  // opens the match so the exercise list can be planned right away.
  const handleAcceptPk = async (matchId: string) => {
    const next = await respondPk(matchId, true).catch(() => null)
    if (!next) return
    setPkMatchId(matchId)
    setView("pk")
  }
  const handleDeclinePk = (matchId: string) => {
    respondPk(matchId, false).catch(() => {})
  }
  const handleOpenPkHistory = () => {
    setPkMatchId(null)
    setPkResultMatchId(null)
    setView("pk-history")
  }
  const handleBackFromPkHistory = () => setView("friends")
  const handleDeletePkMatch = async (matchId: string) => {
    await removePkMatch(matchId)
    if (pkResultMatchId === matchId) setPkResultMatchId(null)
  }

  return {
    handleStartPk,
    handleOpenPk,
    handleOpenPkExercisePicker,
    handleSavePkPick,
    handleBackFromPk,
    handleStartPkSession,
    handleResumePkSession,
    handleOpenPkResult,
    handleOpenPkResultFromHistory,
    handleDonePkResult,
    handleCancelPk,
    handleAcceptPk,
    handleDeclinePk,
    handleOpenPkHistory,
    handleBackFromPkHistory,
    handleDeletePkMatch,
  }
}
