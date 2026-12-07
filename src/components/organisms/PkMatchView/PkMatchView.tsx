// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, Card } from "../../atoms/index"

// Styles
import type { PkClosedReason, PkExercise, PkMatch, PkOpponent, PkProposal } from "../../../types/pk"

// Styles
import "./PkMatchView.css"

const STATUS_LABELS: Record<string, string> = {
  inviting: "pk.statusInviting",
  planning: "pk.statusPlanning",
  active: "pk.statusActive",
  waiting: "pk.statusWaiting",
  finished: "pk.statusFinished",
  declined: "pk.statusDeclined",
  cancelled: "pk.statusCancelled",
}

/** What the PK match screen receives from the app shell. */
export type PkMatchViewProps = {
  match: PkMatch | null
  userId?: string | null
  /** Set when the invitation was withdrawn or ended elsewhere. */
  closedReason?: PkClosedReason | null
  busy?: boolean
  loading?: boolean
  onRespond?: (accept: boolean) => unknown
  onOpenExercisePicker?: () => void
  onRespondProposal?: (proposalId: string, accept: boolean) => unknown
  onReady?: () => unknown
  onCancel?: () => unknown
  onResume?: (match: PkMatch) => unknown
  onOpenResult?: (matchId: string) => unknown
  onBack: () => void
}

/** Full PK lifecycle screen: invite, exercise voting, live session, result. */
export const PkMatchView = ({
  match,
  userId,
  closedReason,
  busy = false,
  loading = false,
  onRespond,
  onOpenExercisePicker,
  onRespondProposal,
  onReady,
  onCancel,
  onResume,
  onOpenResult,
  onBack,
}: PkMatchViewProps) => {
  const { t } = useTranslation()

  // Values
  const opponent: Partial<PkOpponent> = match?.opponent ?? {}
  const opponentName = opponent.name || opponent.email || "?"
  const isInviter = Boolean(match?.creatorId && match.creatorId === userId)
  const approved = match?.exercises || []
  const proposals = match?.proposals || []
  const pending = proposals.filter((item: PkProposal) => item.status === "pending")
  const statusLabel = t(STATUS_LABELS[match?.status ?? ""] || "pk.statusPlanning")
  // The match flips to `waiting` for both players as soon as one of them
  // confirms, so this is the only signal that says whose handshake is missing.
  const selfReady = Boolean(match?.self?.readyAt)
  const closedName = closedReason?.name || "?"
  const closedMessage = closedReason?.type === "cancelled"
    ? t("pk.friendCancelled", { name: closedName })
    : closedReason?.type === "declined"
      ? t("pk.opponentDeclined", { name: closedName })
      : t("pk.ended")

  if (closedReason) {
    return (
      <section className="pk-view" aria-label={t("pk.title")}>
        <Button className="balance-back" onClick={onBack}>{t("common.back")}</Button>
        <Card className="pk-card">
          <h2 className="pk-title">{t("pk.title")}</h2>
          <p className="pk-hint" role="status">{closedMessage}</p>
        </Card>
      </section>
    )
  }

  if (loading || !match) {
    return (
      <section className="pk-view">
        <div className="loading"><span className="spinner" aria-hidden="true"></span> {t("nav.loading")}</div>
      </section>
    )
  }

  return (
    <section className="pk-view" aria-label={t("pk.title")}>
      <Button className="balance-back" onClick={onBack}>{t("common.back")}</Button>
      <Card className="pk-card">
        <h2 className="pk-title">{t("pk.title")}</h2>
        <div className="pk-subtitle-row">
          <p className="pk-subtitle">{t("pk.versus", { name: opponentName })}</p>
          <span className="pk-status" role="status">{statusLabel}</span>
        </div>

        {match.status === "inviting" ? (
          isInviter
            ? (
              <>
                <p className="pk-hint">{t("pk.waitingForAccept", { name: opponentName })}</p>
                <Button variant="ghost" disabled={busy} onClick={() => onCancel?.()}>
                  {t("pk.cancelRequest")}
                </Button>
              </>
            )
            : (
              <div className="pk-actions">
                <Button disabled={busy} onClick={() => onRespond?.(true)}>{t("friends.accept")}</Button>
                <Button variant="ghost" disabled={busy} onClick={() => onRespond?.(false)}>{t("friends.decline")}</Button>
              </div>
            )
        ) : null}

        {match.status === "planning" ? (
          <>
            <h3 className="pk-section-title">{t("pk.approvedExercises")}</h3>
            {approved.length === 0 ? (
              <p className="pk-hint">{t("pk.noExercises")}</p>
            ) : (
              <ul className="pk-exercise-list">
                {approved.map((item: PkExercise) => (
                  <li key={item.id} className="pk-exercise-row">
                    <span>{item.name || t("pk.unknownExercise")}</span>
                    <span className="pk-approved-mark" aria-label={t("pk.approved")}>✓</span>
                  </li>
                ))}
              </ul>
            )}

            {pending.length > 0 ? (
              <>
                <h3 className="pk-section-title">{t("pk.pendingProposals")}</h3>
                <ul className="pk-exercise-list">
                  {pending.map((item: PkProposal) => (
                    <li key={item.id} className="pk-exercise-row">
                      <span className="pk-proposal-name">{item.name || t("pk.unknownExercise")}</span>
                      {item.proposedBy === userId ? (
                        <span className="pk-hint">{t("pk.waitingApproval", { name: opponentName })}</span>
                      ) : (
                        <span className="pk-proposal-actions">
                          <Button disabled={busy} onClick={() => onRespondProposal?.(item.id, true)}>
                            {t("pk.approve")}
                          </Button>
                          <Button variant="ghost" disabled={busy} onClick={() => onRespondProposal?.(item.id, false)}>
                            {t("pk.reject")}
                          </Button>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}

            <Button
              variant="secondary"
              className="pk-propose-open"
              disabled={busy}
              onClick={() => onOpenExercisePicker?.()}
            >
              {t("pk.chooseExercise")}
            </Button>
            <p className="pk-hint">{t("pk.pickFromLibrary")}</p>
            <p className="pk-hint">{t("pk.proposeHint", { name: opponentName })}</p>
            <Button
              className="pk-primary"
              disabled={busy || approved.length === 0}
              onClick={() => onReady?.()}
            >
              {t("pk.ready")}
            </Button>
          </>
        ) : null}

        {match.status === "active" ? (
          <div className="pk-actions">
            <p className="pk-hint">{t("pk.trainingNow")}</p>
            {match.self?.sessionId ? (
              <Button disabled={busy} onClick={() => onResume?.(match)}>{t("pk.continueTraining")}</Button>
            ) : null}
          </div>
        ) : null}

        {match.status === "waiting" ? (
          selfReady ? (
            <div className="pk-actions">
              <p className="pk-hint" role="status">
                {t("pk.waitingBothReady", { name: opponentName })}
              </p>
              <Button variant="ghost" disabled={busy} onClick={() => onCancel?.()}>
                {t("pk.cancelWaiting")}
              </Button>
            </div>
          ) : (
            // The opponent confirmed first: this player still owes their own
            // confirmation, and without this control the match never starts.
            <>
              <p className="pk-hint" role="status">
                {t("pk.opponentReady", { name: opponentName })}
              </p>
              <p className="pk-hint">{t("pk.startsWhenBothReady")}</p>
              <div className="pk-actions">
                <Button disabled={busy} onClick={() => onReady?.()}>
                  {t("pk.ready")}
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => onCancel?.()}>
                  {t("pk.cancelWaiting")}
                </Button>
              </div>
            </>
          )
        ) : null}

        {match.status === "finished" ? (
          <div className="pk-actions">
            <Button disabled={busy} onClick={() => onOpenResult?.(match.id)}>{t("pk.viewResult")}</Button>
          </div>
        ) : null}

        {match.status === "declined" || match.status === "cancelled" ? (
          <p className="pk-hint">
            {match.result?.reason === "start-timeout" ? t("pk.startTimeout") : t("pk.ended")}
          </p>
        ) : null}
      </Card>
    </section>
  )
}
