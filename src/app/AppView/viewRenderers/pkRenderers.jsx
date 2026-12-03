// Components
import { PkHistoryPage } from "../../PkHistoryPage/PkHistoryPage.jsx"
import { PkPage } from "../../PkPage/PkPage.jsx"
import { PkResultPage } from "../../PkResultPage/PkResultPage.jsx"

export const pkRenderers = {
  "pk-history": (p) => (
    <PkHistoryPage
      banner={p.banner}
      matches={p.pkMatches}
      user={p.user}
      onOpen={p.handleOpenPkResultFromHistory}
      onDelete={p.handleDeletePkMatch}
      onBack={p.handleBackFromPkHistory}
    />
  ),
  pk: (p) => (
    <PkPage
      banner={p.banner}
      matchId={p.pkMatchId}
      user={p.user}
      showError={p.showError}
      translate={p.t}
      onOpenExercisePicker={p.handleOpenPkExercisePicker}
      onStartSession={p.handleStartPkSession}
      onResumeSession={p.handleResumePkSession}
      onOpenResult={p.handleOpenPkResult}
      onBack={p.handleBackFromPk}
    />
  ),
  "pk-result": (p) => (
    <PkResultPage
      banner={p.banner}
      matchId={p.pkResultMatchId}
      user={p.user}
      busy={p.pkBusy}
      throwCounts={p.throwCounts}
      showError={p.showError}
      translate={p.t}
      onThrow={p.handleThrowTo}
      onBack={p.handleDonePkResult}
    />
  ),
}
