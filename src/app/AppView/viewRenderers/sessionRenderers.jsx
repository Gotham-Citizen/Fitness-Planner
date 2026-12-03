// Components
import { HistoryPage } from "../../HistoryPage/HistoryPage.jsx"
import { SessionPage } from "../../SessionPage/SessionPage.jsx"
import { SummaryPage } from "../../SummaryPage/SummaryPage.jsx"
import { WorkoutHistoryPage } from "../../WorkoutHistoryPage/WorkoutHistoryPage.jsx"

// Utils
import { profileBodyweightKg } from "../../../lib/bodyweight.js"
import { resolveAlertSound } from "../../../lib/timerAlert.js"

const JOURNAL_RETURN_VIEWS = ["journal", "personal-records", "workout-history"]

export const sessionRenderers = {
  session: (p) => (
    <SessionPage
      banner={p.banner}
      pageTitle={p.t("session.activeTitle", { name: p.activeSessionList?.name || p.t("common.appName") })}
      sidebar={p.librarySidebar}
      list={p.activeSessionList}
      session={p.activeSession}
      effortScale={p.user?.effortScale || "rir"}
      timerSound={resolveAlertSound(p.user?.timerPlaySound ?? 1, p.user?.timerSound || "beep")}
      timerVibrate={p.user?.timerVibrate ?? 1}
      timerFlash={p.user?.timerFlash ?? 0}
      defaultWeightUnit={p.user?.unit || "kg"}
      invalidSetIds={p.invalidFinishIds}
      onLogSet={p.handleLogSet}
      onUpdateSet={p.handleUpdateSet}
      onDeleteSet={p.handleDeleteSet}
      onFinish={p.handleFinishSession}
      onBack={p.guardedBackFromSession}
    />
  ),
  summary: (p) => (
    <SummaryPage
      banner={p.banner}
      pageTitle={p.t("summary.complete")}
      sidebar={p.librarySidebar}
      list={p.summaryList}
      exercises={p.exercises}
      session={p.summarySession}
      previousSessions={p.allSessions}
      gender={p.user?.gender ?? null}
      weightUnit={p.user?.unit || "kg"}
      bodyweightKg={profileBodyweightKg(p.user)}
      onDone={p.handleDoneSummary}
    />
  ),
  history: (p) => (
    <HistoryPage
      banner={p.banner}
      pageTitle={p.t("history.title", { name: p.historyList?.name || p.t("common.appName") })}
      sidebar={p.librarySidebar}
      list={p.historyList}
      sessions={p.historySessions}
      onBack={p.handleBackFromHistory}
      onOpenSummary={p.handleOpenHistorySummary}
      onDeleteSession={p.handleDeleteHistorySession}
      onClearAll={p.handleClearHistorySessions}
    />
  ),
  "workout-history": (p) => (
    <WorkoutHistoryPage
      banner={p.banner}
      list={p.historyList}
      title={p.t("journal.workoutHistory")}
      sessions={p.historySessions}
      exercises={p.exercises || []}
      onBack={() => {
        p.setHistorySessions([])
        p.setHistoryList(null)
        p.setHistorySummaryList(null)
        p.setView("journal")
      }}
      onOpenSummary={(session) => p.handleOpenHistorySummary(session, "workout-history")}
      onDeleteSession={p.handleDeleteHistorySession}
    />
  ),
  "history-summary": (p) => {
    const list = p.historySummaryList || p.historyList
    return (
      <SummaryPage
        banner={p.banner}
        pageTitle={p.t("history.title", { name: list.name || p.t("common.appName") })}
        sidebar={JOURNAL_RETURN_VIEWS.includes(p.historyReturnView) ? null : p.librarySidebar}
        list={list}
        session={p.historySummarySession}
        mode="history"
        heroTitle={list.name}
        previousSessions={p.historySessions}
        gender={p.user?.gender ?? null}
        weightUnit={p.user?.unit || "kg"}
        bodyweightKg={profileBodyweightKg(p.user)}
        onBack={p.handleBackFromHistorySummary}
      />
    )
  },
}
