// React
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

// Utils
import { fetchAllSessions as fetchAllUserSessions, fetchSessionsForList } from "../lib/index.js"
import { daysSinceLastWorkout, exerciseRecordTotal } from "../lib/journal.js"
import { buildInactiveReaction, INACTIVITY_DAYS } from "../lib/memes.js"
import { buildRecentRows } from "../lib/recent.js"
import { computeRecovery } from "../lib/recovery.js"
import { classifySets } from "../lib/setValidation.js"

// Constants
const RECOVERY_VIEWS = ["workouts", "journal", "balance", "structural-balance", "personal-records", "streak"]

/**
 * Shared session cache: recovery data, inactivity nudge, recent-muscle rows,
 * journal filtering and derived loading flags. All readers use the same
 * all-sessions snapshot so a completed workout updates them together.
 */
export const useSessionData = ({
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
}) => {
  // State
  const [allSessions, setAllSessions] = useState([])
  const [sessionTick, setSessionTick] = useState(0)
  const [recoveryKey, setRecoveryKey] = useState(null)
  const [inactiveNudge, setInactiveNudge] = useState(null)
  const nudgeStartedRef = useRef(false)

  // Actions
  const fetchAllSessions = useCallback(() => {
    if (!authenticated) return Promise.resolve([])
    // Single endpoint covering live + deleted lists (journal history).
    // Falls back to per-list fan-out for servers predating /api/sessions.
    return fetchAllUserSessions().catch(() => {
      if (workoutLists.length === 0) return []
      return Promise.all(workoutLists.map((l) => fetchSessionsForList(l.id).catch(() => []))).then((groups) =>
        groups.flat(),
      )
    })
  }, [authenticated, workoutLists])

  // Values
  const recoveryCacheKey = `${workoutLists.map((l) => l.id).join(",")}#${sessionTick}`

  useEffect(() => {
    if (!RECOVERY_VIEWS.includes(view) || recoveryKey === recoveryCacheKey) return
    let cancelled = false
    fetchAllSessions()
      .then((flat) => {
        if (!cancelled) {
          setAllSessions(flat)
          setRecoveryKey(recoveryCacheKey)
        }
      })
      .catch((err) => {
        console.error("Failed to load sessions for recovery", err)
      })
    return () => {
      cancelled = true
    }
  }, [view, recoveryCacheKey, recoveryKey, fetchAllSessions])

  // Leaving an unfinished session (any exit path) restores the nudge.
  // Declared before the nudge effect so a same-render exit to Home re-shows it.
  useEffect(() => {
    if (view !== "session") nudgeStartedRef.current = false
  }, [view])

  // Inactivity nudge — rechecked every time Home is entered, until a workout
  // is started. No per-day suppression: an ignored nudge comes back on visit.
  useEffect(() => {
    if (!authLoaded || !authenticated || view !== "home" || nudgeStartedRef.current) return
    let cancelled = false
    fetchAllSessions()
      .then((sessions) => {
        if (cancelled) return
        const days = daysSinceLastWorkout(sessions)
        const reaction = days !== null && days >= INACTIVITY_DAYS
          ? buildInactiveReaction(user?.memeMode)
          : null
        setInactiveNudge(reaction ? { userId: user.id, reaction } : null)
      })
      .catch((err) => {
        console.error("Failed to check meme inactivity", err)
        setInactiveNudge(null)
      })
    return () => {
      cancelled = true
    }
  }, [view, authLoaded, authenticated, user?.id, user?.memeMode, sessionTick, fetchAllSessions])

  // Lazy sessions load for the library's Recent tab (first open only).
  useEffect(() => {
    if (!recentRequested || recoveryKey === recoveryCacheKey) return
    let cancelled = false
    fetchAllSessions()
      .then((flat) => {
        if (!cancelled) {
          setAllSessions(flat)
          setRecoveryKey(recoveryCacheKey)
        }
      })
      .catch((err) => {
        console.error("Failed to load sessions for recent muscles", err)
      })
    return () => {
      cancelled = true
    }
  }, [recentRequested, recoveryCacheKey, recoveryKey, fetchAllSessions])

  const recentLoading = recentRequested && workoutLists.length > 0 && recoveryKey !== recoveryCacheKey
  const recoveryLoading = authenticated && view === "workouts" && workoutLists.length > 0 && recoveryKey !== recoveryCacheKey
  const journalLoading = authenticated && view === "journal" && workoutLists.length > 0 && recoveryKey !== recoveryCacheKey

  const liveSessions = useMemo(() => {
    if (!exercises || workoutLists.length === 0) return []
    const liveIds = new Set(workoutLists.map((l) => l.id))
    return allSessions.filter((s) => !s.listId || liveIds.has(s.listId))
  }, [exercises, allSessions, workoutLists])

  const journalSessions = useMemo(() => {
    // Journal keeps deleted lists' sessions; live-only feeds stay on liveSessions.
    if (journalFilterListId === "all") return allSessions
    return allSessions.filter((s) => s.listId === journalFilterListId)
  }, [allSessions, journalFilterListId])

  // Journal subtitle total: all workout sessions, independent of the filter.
  const exerciseTotal = useMemo(() => exerciseRecordTotal(allSessions), [allSessions])

  // Set ids with weight-but-no-reps, highlighted after a blocked Finish attempt.
  // Recomputed live so rows un-highlight as soon as reps are entered.
  const invalidFinishIds = useMemo(
    () => (finishAttempted && activeSession ? classifySets(activeSession.sets).invalidIds : []),
    [finishAttempted, activeSession],
  )

  const recovery = useMemo(
    () => (exercises ? computeRecovery({ exercises, allSessions: liveSessions }) : []),
    [exercises, liveSessions],
  )

  const recentRows = useMemo(
    () => buildRecentRows({ hierarchy, allSessions: liveSessions, viewedLog: viewedTargets }),
    [hierarchy, liveSessions, viewedTargets],
  )

  const resetNudge = () => {
    nudgeStartedRef.current = false
  }

  return {
    allSessions,
    setAllSessions,
    sessionTick,
    setSessionTick,
    recoveryKey,
    setRecoveryKey,
    inactiveNudge,
    setInactiveNudge,
    nudgeStartedRef,
    resetNudge,
    recentLoading,
    recoveryLoading,
    journalLoading,
    liveSessions,
    journalSessions,
    exerciseTotal,
    invalidFinishIds,
    recovery,
    recentRows,
  }
}
