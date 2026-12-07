// React
import { useCallback, useEffect, useMemo, useState } from "react"

import type { AppView } from "./types"

// Utils
import { fetchAllSessions as fetchAllUserSessions, fetchSessionsForList } from "../lib/index"
import { daysSinceLastWorkout, exerciseRecordTotal } from "../lib/journal"
import { buildInactiveReaction, INACTIVITY_DAYS } from "../lib/memes"
import type { HierarchyCategory } from "../lib/muscles"
import type { ViewedTarget } from "../lib/recent"
import { buildRecentRows } from "../lib/recent"
import { computeRecovery } from "../lib/recovery"
import { classifySets } from "../lib/setValidation"

import type { Exercise } from "../types/exercise"
import type { User } from "../types/user"
import type { Session, WorkoutList } from "../types/workout"

/** A picked inactivity meme, as `buildInactiveReaction` returns it. */
type Reaction = NonNullable<ReturnType<typeof buildInactiveReaction>>

/** The inactivity nudge currently on screen (its owner plus the reaction). */
export type InactiveNudge = { userId: string; reaction: Reaction }

// Type declarations
type LoadedNudge = {
  userId: string
  reaction: Reaction | null
  sessionTick: number
}

/** Everything the shared session cache reads from the app shell. */
export type SessionDataArgs = {
  authenticated: boolean
  authLoaded: boolean
  view: AppView
  user: User | null
  exercises: Exercise[] | null
  workoutLists: WorkoutList[]
  hierarchy: HierarchyCategory[]
  viewedTargets: ViewedTarget[]
  journalFilterListId: string
  finishAttempted: boolean
  activeSession: Session | null
  recentRequested: boolean
}

// Constants
const RECOVERY_VIEWS = ["workouts", "journal", "balance", "structural-balance", "personal-records", "streak"]

// The randomly picked nudge media is cached for the lifetime of the mounted
// app. Navigating between tabs reuses it; a full reload (or app restart) picks
// a new one. Keyed by user so logout/login never leaks a reaction across users.
let loadedNudge: LoadedNudge | null = null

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
}: SessionDataArgs) => {
  // State
  const [allSessions, setAllSessions] = useState<Session[]>([])
  const [sessionTick, setSessionTick] = useState(0)
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null)
  const [inactiveNudge, setInactiveNudge] = useState<InactiveNudge | null>(null)
  const [sessionNudgeStarted, setSessionNudgeStarted] = useState(false)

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
  // Leaving a session flips `view`, so the flag derives false without an
  // effect and without reading a ref during render.
  const nudgeStarted = view === "session" && sessionNudgeStarted
  // A finished workout bumps sessionTick. Keying the cache to it means the
  // nudge is re-evaluated after training but survives ordinary tab switches.
  const cachedReaction = loadedNudge
    && loadedNudge.userId === user?.id
    && loadedNudge.sessionTick === sessionTick
    ? loadedNudge.reaction
    : null
  const visibleInactiveNudge = inactiveNudge ?? (
    view === "home" && authenticated && !nudgeStarted && cachedReaction
      ? { userId: user?.id ?? "", reaction: cachedReaction }
      : null
  )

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

  // Inactivity nudge — rechecked every time Home is entered, until a workout
  // is started. The media itself is picked once per app load: tab switches
  // reuse the cached reaction instead of reshuffling it on every visit.
  useEffect(() => {
    if (!authLoaded || !authenticated || view !== "home" || nudgeStarted) return
    // A cached reaction is exposed by `visibleInactiveNudge` during render;
    // re-entering Home must not reshuffle it or trigger a cascading render.
    if (loadedNudge
      && loadedNudge.userId === user?.id
      && loadedNudge.sessionTick === sessionTick
      && loadedNudge.reaction) return
    let cancelled = false
    fetchAllSessions()
      .then((sessions) => {
        if (cancelled) return
        const days = daysSinceLastWorkout(sessions)
        const reaction = days !== null && days >= INACTIVITY_DAYS
          ? buildInactiveReaction(user?.memeMode)
          : null
        loadedNudge = reaction ? { userId: user?.id ?? "", reaction, sessionTick } : null
        setInactiveNudge(reaction ? { userId: user?.id ?? "", reaction } : null)
      })
      .catch((err) => {
        console.error("Failed to check meme inactivity", err)
        setInactiveNudge(null)
      })
    return () => {
      cancelled = true
    }
  }, [view, authLoaded, authenticated, nudgeStarted, user?.id, user?.memeMode, sessionTick, fetchAllSessions])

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
    setSessionNudgeStarted(false)
    loadedNudge = null
  }

  return {
    allSessions,
    setAllSessions,
    sessionTick,
    setSessionTick,
    recoveryKey,
    setRecoveryKey,
    inactiveNudge: visibleInactiveNudge,
    setInactiveNudge,
    nudgeStarted,
    setNudgeStarted: setSessionNudgeStarted,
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
