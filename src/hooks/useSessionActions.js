// React
import { useState } from "react"

// Utils
import { completeSession, createSession } from "../lib/index.js"
import { streakSnapshotFromSessions } from "../lib/journal.js"
import { buildFinishReaction, buildRankUpReaction } from "../lib/memes.js"
import { rankUpForSession } from "../lib/ranks.js"
import { firstScheduledWorkout, todayEntry } from "../lib/schedule.js"
import { classifySets } from "../lib/setValidation.js"

/**
 * Starting, finishing and abandoning a workout, including validation,
 * serialized set-write checks, rank-up reactions and summary hand-off.
 */
export const useSessionActions = ({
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
  setNudgeStarted,
  setInactiveNudge,
  setFinishAttempted,
  setPostFinishGuard,
  enqueueMeme,
  showError,
  translate,
  flushPendingMutations,
  hasFailedMutations,
  resetMutations,
  setStreakSnapshot,
  setStreakReturnView,
  pkResultMatchId,
}) => {
  // State
  const [startingSession, setStartingSession] = useState(false)
  const [summarySession, setSummarySession] = useState(null)
  const [summaryList, setSummaryList] = useState(null)

  // Actions
  const handleStartSession = async (list) => {
    if (!authenticated) {
      goLogin()
      return
    }
    try {
      setStartingSession(true)
      setFinishAttempted(false)
      resetMutations()
      const session = await createSession(list.id)
      setNudgeStarted(true)
      setInactiveNudge(null)
      setActiveSession(session)
      setActiveSessionList(list)
      setView("session")
    } catch (err) {
      console.error(err)
      showError(translate("errors.startSession"))
    } finally {
      setStartingSession(false)
    }
  }

  const handleStartFirstScheduledWorkout = () => {
    const entry = todayEntry(user?.schedule)
    const todayList = entry?.type === "workout"
      ? workoutLists.find((list) => list?.id === entry.listId) ?? null
      : null
    const list = todayList ?? firstScheduledWorkout(user?.schedule, workoutLists)
    if (list) handleStartSession(list)
  }

  const handleFinishSession = async (sessionId, setsOverride) => {
    await flushPendingMutations()
    if (hasFailedMutations()) {
      showError(translate("errors.unsavedSets"))
      return
    }
    const sets = Array.isArray(setsOverride)
      ? setsOverride
      : activeSession?.id === sessionId ? activeSession.sets || [] : []
    const pre = classifySets(sets)
    if (pre.invalidIds.length > 0) {
      setFinishAttempted(true)
      showError(translate("errors.needsReps", { count: pre.invalidIds.length }))
      return
    }
    if (pre.validCount === 0) {
      setFinishAttempted(true)
      showError(translate("errors.noSets"))
      return
    }
    try {
      const updated = await completeSession(sessionId)
      setFinishAttempted(false)
      setSessionTick((n) => n + 1)
      setNudgeStarted(false)
      if (updated) {
        const rankUp = rankUpForSession(
          updated,
          allSessions,
          [...(activeSessionList?.exercises || []), ...(exercises || [])],
          user?.gender ?? "male",
        )
        if (rankUp) enqueueMeme(buildRankUpReaction(user?.memeMode, rankUp.from, rankUp.to))
        enqueueMeme(buildFinishReaction(user?.memeMode))
        setAllSessions((prev) => [...prev.filter((s) => s?.id !== updated.id), updated])
        setSummarySession(updated)
        setSummaryList(activeSessionList)
        setPostFinishGuard(true)
        setView("summary")
      } else {
        setView("workouts")
      }
      setActiveSession(null)
      setActiveSessionList(null)
      resetMutations()
    } catch (err) {
      console.error(err)
      if (err?.code === "INCOMPLETE_SETS" || err?.code === "EMPTY_SESSION") {
        setFinishAttempted(true)
        showError(err.message || translate("errors.incompleteSets"))
      } else {
        showError(translate("errors.finishSession"))
      }
    }
  }

  const handleDoneSummary = () => {
    const sessions = summarySession
      ? [...allSessions.filter((s) => s?.id !== summarySession.id), summarySession]
      : allSessions
    setStreakSnapshot(streakSnapshotFromSessions(sessions))
    setStreakReturnView(pkResultMatchId ? "pk-result" : "workouts")
    setSummarySession(null)
    setSummaryList(null)
    setView("streak")
  }

  const handleBackFromSession = () => {
    setFinishAttempted(false)
    setView("workouts")
    setActiveSession(null)
    setActiveSessionList(null)
    resetMutations()
  }

  return {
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
  }
}
