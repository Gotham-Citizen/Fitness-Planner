// React
import { useState } from "react"

import type { AppView, SessionsSetter, Setter, ShowError, Translate, ViewSetter } from "./types"

import type { StreakSnapshot } from "../app/useSessionUiState"

// Utils
import { clearSessionsForList, deleteSession, fetchAllSessions, fetchSessionsForList, streakSnapshotFromSessions } from "../lib/index";

import type { Exercise, Session, WorkoutList } from "../types/index"

/** Everything the history/journal/PR pages read from the app shell. */
export type HistoryActionsArgs = {
  reportPkFinish?: () => Promise<unknown>
  allSessions: Session[]
  setAllSessions: SessionsSetter
  setSessionTick: Setter<number>
  workoutLists: WorkoutList[]
  exercises: Exercise[] | null
  saveJournalScroll: () => void
  setSelectedExercise: Setter<Exercise | null>
  setView: ViewSetter
  setPostFinishGuard: Setter<boolean>
  streakReturnView: AppView
  setStreakSnapshot: (snapshot: StreakSnapshot) => void
  setStreakReturnView: Setter<AppView>
  showError: ShowError
  translate: Translate
}

/**
 * Workout history, journal drill-downs, personal records and streak pages.
 * History keeps deleted lists' sessions; the all-sessions view uses a
 * synthetic list so the shared summary renderer has exercise metadata.
 */
export const useHistoryActions = ({
  reportPkFinish,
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
  translate,
}: HistoryActionsArgs) => {
  // State
  const [historySessions, setHistorySessions] = useState<Session[]>([])
  const [historyList, setHistoryList] = useState<WorkoutList | null>(null)
  const [historySummaryList, setHistorySummaryList] = useState<WorkoutList | null>(null)
  const [historySummarySession, setHistorySummarySession] = useState<Session | null>(null)
  const [historyReturnView, setHistoryReturnView] = useState<AppView>("workouts")

  // Actions
  const handleShowHistory = async (list: WorkoutList) => {
    // Open the page at once with the sessions already in memory, then replace
    // them when the server answers, so the tap does not wait for the network.
    setHistoryList(list)
    setHistoryReturnView("workouts")
    setHistorySessions(allSessions.filter((s) => s.listId === list.id))
    setView("history")
    try {
      const sessions = await fetchSessionsForList(list.id)
      setHistorySessions(sessions)
    } catch (err) {
      console.error(err)
      showError(translate("errors.loadSessions"))
    }
  }

  // History summaries need exercise metadata for names, ranks and effort
  // settings. The all-sessions view uses a synthetic list with no exercises,
  // so resolve from saved lists and fall back to the exercise catalog.
  const resolveHistorySummaryList = (session: Session): WorkoutList => {
    const saved = workoutLists.find((list) => list.id === session?.listId)
    const base = saved || {
      id: session?.listId || "__all",
      name: session?.listName || translate("common.deletedWorkout"),
      exercises: [],
    }
    const byId = new Map<string | number, Exercise>()
    for (const exercise of base.exercises || []) byId.set(exercise.id, exercise)
    for (const exercise of exercises || []) {
      if (!byId.has(exercise.id)) byId.set(exercise.id, exercise)
    }
    // Catalog rows carry no per-list settings, but summaries only read the
    // movement's own fields, so the merged rows stand in for list rows.
    return { ...base, exercises: Array.from(byId.values()) as WorkoutList["exercises"] }
  }

  // M4 — all-sessions history. Uses a synthetic list so the shared
  // "history-summary" branch (which requires `historyList`) can render.
  const handleShowAllHistory = async () => {
    saveJournalScroll()
    try {
      const all = await fetchAllSessions()
      const sorted = [...all].sort((a, b) =>
        String(b.completedAt || "").localeCompare(String(a.completedAt || "")),
      )
      setHistorySessions(sorted)
      setHistoryList({
        id: "__all",
        name: translate("journal.workoutHistory"),
        exercises: [],
      })
      setHistoryReturnView("workout-history")
      setView("workout-history")
    } catch (err) {
      console.error(err)
      showError(err?.message || translate("errors.loadSessions"))
    }
  }

  const handleOpenJournalSession = (session: Session) => {
    saveJournalScroll()
    const list = resolveHistorySummaryList(session)
    setHistoryList(list)
    setHistorySummaryList(list)
    setHistorySessions(allSessions.filter((s) => s.listId === session.listId))
    setHistorySummarySession(session)
    setHistoryReturnView("journal")
    setView("history-summary")
  }

  // Opens the full personal-records page from the journal view.
  const handleOpenPersonalRecords = () => {
    saveJournalScroll()
    setSelectedExercise(null)
    setView("personal-records")
  }

  // Opens the streak page from the journal's View more button.
  const handleOpenStreak = () => {
    saveJournalScroll()
    setStreakSnapshot(streakSnapshotFromSessions(allSessions))
    setStreakReturnView("journal")
    setView("streak")
  }

  // Bottom Done on the streak page: report the PK result first when this
  // workout belongs to a match, then back to where the page was opened from.
  const handleDoneStreak = async () => {
    if (streakReturnView === "pk-result") {
      try {
        await reportPkFinish?.()
        setView("pk-result")
      } catch (err) {
        console.error(err)
        showError(translate("pk.finishError"))
        setPostFinishGuard(false)
        setView("workouts")
      }
      return
    }
    setStreakSnapshot({ weeks: 0, totalDays: 0 })
    setPostFinishGuard(false)
    setView(streakReturnView === "journal" ? "journal" : "workouts")
  }

  // Opens the summary of the session a PR was set in. Returns to the
  // personal-records page (not the journal) so the user keeps their context.
  const handleOpenPersonalRecordsSession = (session: Session) => {
    saveJournalScroll()
    const list = resolveHistorySummaryList(session)
    setHistoryList(list)
    setHistorySummaryList(list)
    setHistorySessions(allSessions.filter((s) => s.listId === session.listId))
    setHistorySummarySession(session)
    setHistoryReturnView("personal-records")
    setView("history-summary")
  }

  const handleBackFromHistory = () => {
    setView("workouts")
    setHistorySessions([])
    setHistoryList(null)
    setHistorySummaryList(null)
    setHistorySummarySession(null)
  }

  const handleOpenHistorySummary = (session: Session, from: AppView = "history") => {
    setHistorySummarySession(session)
    setHistorySummaryList(resolveHistorySummaryList(session))
    setHistoryReturnView(from)
    setView("history-summary")
  }

  const handleBackFromHistorySummary = () => {
    setHistorySummarySession(null)
    setHistorySummaryList(null)
    if (historyReturnView === "journal") setView("journal")
    else if (historyReturnView === "personal-records") setView("personal-records")
    else if (historyReturnView === "workout-history") setView("workout-history")
    else setView("history")
  }

  const handleDeleteHistorySession = async (sessionId: string) => {
    try {
      await deleteSession(sessionId)
      setHistorySessions((prev) => prev.filter((s) => s.id !== sessionId))
      setAllSessions((prev) => prev.filter((s) => s.id !== sessionId))
      setSessionTick((n) => n + 1)
      if (historySummarySession?.id === sessionId) {
        setHistorySummarySession(null)
        if (historyReturnView === "journal") setView("journal")
        else if (historyReturnView === "personal-records") setView("personal-records")
        else if (historyReturnView === "workout-history") setView("workout-history")
        else setView("history")
      }
    } catch (err) {
      console.error(err)
      showError(translate("errors.deleteSession"))
    }
  }

  const handleClearHistorySessions = async () => {
    if (!historyList) return
    try {
      await clearSessionsForList(historyList.id)
      setHistorySessions([])
      setAllSessions((prev) => prev.filter((s) => s.listId !== historyList.id))
      setSessionTick((n) => n + 1)
      setHistorySummarySession(null)
    } catch (err) {
      console.error(err)
      showError(translate("errors.clearSessions"))
    }
  }

  return {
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
  }
}
