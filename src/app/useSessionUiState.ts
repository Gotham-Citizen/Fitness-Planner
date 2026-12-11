import { useState } from "react"

import type { AppView } from "../hooks/types"

import type { Exercise } from "../types/exercise"
import type { Session, WorkoutList } from "../types/workout"

/** Weeks trained and total workout days, as the streak card reads them. */
export type StreakSnapshot = { weeks: number; totalDays: number }

/**
 * Session-flow state shared by the data hooks: the workout being logged, the
 * summary and streak screens that follow it, and the sheets the session can
 * open. Kept separate from the fetches so the fetches can be wired below.
 */
export const useSessionUiState = () => {
  const [activeSession, setActiveSession] = useState<Session | null>(null)
  const [activeSessionList, setActiveSessionList] = useState<WorkoutList | null>(null)
  const [saveTarget, setSaveTarget] = useState<Exercise | null>(null)
  const [recentRequested, setRecentRequested] = useState(false)
  const [finishAttempted, setFinishAttempted] = useState(false)
  const [streakSnapshot, setStreakSnapshot] = useState<StreakSnapshot>({ weeks: 0, totalDays: 0 })
  const [streakReturnView, setStreakReturnView] = useState<AppView>("workouts")
  const [postFinishGuard, setPostFinishGuard] = useState(false)

  return {
    activeSession,
    setActiveSession,
    activeSessionList,
    setActiveSessionList,
    saveTarget,
    setSaveTarget,
    recentRequested,
    setRecentRequested,
    finishAttempted,
    setFinishAttempted,
    streakSnapshot,
    setStreakSnapshot,
    streakReturnView,
    setStreakReturnView,
    postFinishGuard,
    setPostFinishGuard,
  }
}
