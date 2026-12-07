import type { AppViewProps } from "../../appViewProps"
// Components
import { PkHistoryPage } from "../../PkHistoryPage/PkHistoryPage"
import { PkPage } from "../../PkPage/PkPage"
import { PkResultPage } from "../../PkResultPage/PkResultPage"

export const pkRenderers = {
  "pk-history": (p: AppViewProps) => (
    <PkHistoryPage
      banner={p.banner}
      matches={p.pkMatches}
      user={p.user}
      onOpen={p.handleOpenPkResultFromHistory}
      onDelete={p.handleDeletePkMatch}
      onBack={p.handleBackFromPkHistory}
    />
  ),
  pk: (p: AppViewProps) => (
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
  "pk-result": (p: AppViewProps) => (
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
