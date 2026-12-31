// React
import { type RefObject, useRef } from "react";

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, Card } from "../../atoms"
import { PageCarousel, PkScoreBreakdown, ThrowItemButtons } from "../../molecules"

// Types
import type { PkMatch, PkOpponent, ThrowRequest, ThrowType, User } from "../../../types/index"

// Styles
import "./PkResultView.css"

type AvatarBadgeProps = { name: string; winner: boolean }

const AvatarBadge = ({ name, winner }: AvatarBadgeProps) => (
  <span className={`pk-result-avatar${winner ? " is-winner" : ""}`} aria-hidden="true">
    {name.charAt(0).toUpperCase()}
  </span>
)

type ResultSummaryProps = {
  selfName: string
  opponentName: string
  selfScore: number
  opponentScore: number
  draw: boolean
  selfWon: boolean
  opponentCellRef: RefObject<HTMLDivElement | null>
  opponentId?: string | null
  tieBreak?: "draw" | "score" | "duration" | "volume"
  busy: boolean
  onThrow: (type: ThrowType, count: number, buttonEl: HTMLElement | null) => void
}

const ResultSummary = ({
  selfName,
  opponentName,
  selfScore,
  opponentScore,
  draw,
  selfWon,
  opponentCellRef,
  opponentId,
  tieBreak,
  busy,
  onThrow,
}: ResultSummaryProps) => {
  const { t } = useTranslation()
  const tieBreakNote = tieBreak === "duration"
    ? t("pk.tieBreakDuration")
    : tieBreak === "volume"
      ? t("pk.tieBreakVolume")
      : tieBreak === "draw"
        ? t("pk.tieBreakDraw")
        : null

  return (
    <div className="pk-result-summary">
      <div className="pk-result-summary-main">
        <h2 className="pk-result-title">{t("pk.resultTitle")}</h2>

        <div className="pk-result-avatars">
          <div className="pk-result-avatar-cell">
            <AvatarBadge name={selfName} winner={!draw && selfWon} />
            <span className="pk-result-avatar-name">{selfName}</span>
            <span className={`pk-result-score${!draw && selfWon ? " is-winner" : ""}`}>{selfScore}</span>
          </div>
          <div className="pk-result-avatar-cell" ref={opponentCellRef}>
            <AvatarBadge name={opponentName} winner={!draw && !selfWon} />
            <span className="pk-result-avatar-name">{opponentName}</span>
            <span className={`pk-result-score${!draw && !selfWon ? " is-winner" : ""}`}>{opponentScore}</span>
          </div>
        </div>

        <p className="pk-result-headline" role="status">
          {draw
            ? t("pk.draw")
            : selfWon
              ? t("pk.youWon")
              : t("pk.opponentWon", { name: opponentName })}
        </p>

        {tieBreakNote ? <p className="pk-result-tiebreak">{tieBreakNote}</p> : null}
      </div>

      {opponentId ? (
        <div className="pk-result-throw">
          <p className="pk-result-throw-label">{t("pk.throwAt", { name: opponentName })}</p>
          <ThrowItemButtons disabled={busy} onThrow={onThrow} />
        </div>
      ) : null}
    </div>
  )
}

/** Result step shown after the normal meme/summary/streak flow. */
/** What the result screen needs from the shell. */
export type PkResultViewProps = {
  match: PkMatch | null
  user: User | null
  busy?: boolean
  onThrow?: (request: ThrowRequest) => Promise<unknown> | void
  onBack: () => void
}

export const PkResultView = ({
  match,
  user,
  busy = false,
  onThrow,
  onBack,
}: PkResultViewProps) => {
  const { t } = useTranslation()
  const opponentCellRef = useRef<HTMLDivElement | null>(null)

  const result = match?.result
  const opponent: Partial<PkOpponent> = match?.opponent ?? {}
  const opponentName = opponent.name || opponent.email || "?"
  const selfName = user?.name || user?.email || "?"
  const winnerId = match?.winnerId || result?.winnerId || null
  const draw = !winnerId
  const selfWon = winnerId === user?.id
  const selfScore = (user?.id && result?.scores?.[user.id]) || 0
  const opponentScore = (opponent.id && result?.scores?.[opponent.id]) || 0

  const target = { id: opponent.id ?? "", name: opponentName }

  const handleThrow = (type: ThrowType, count: number, buttonEl: HTMLElement | null) => {
    const toEl = opponentCellRef.current!.querySelector<HTMLElement>(".pk-result-avatar")
    onThrow?.({ toUser: target, type, count, source: "pk", matchId: match!.id, fromEl: buttonEl, toEl })
  }

  const summary = (
    <ResultSummary
      selfName={selfName}
      opponentName={opponentName}
      selfScore={selfScore}
      opponentScore={opponentScore}
      draw={draw}
      selfWon={selfWon}
      opponentCellRef={opponentCellRef}
      opponentId={opponent.id}
      tieBreak={result?.tieBreak}
      busy={busy}
      onThrow={handleThrow}
    />
  )

  return (
    <section className="pk-result-view" aria-label={t("pk.resultTitle")}>
      <div className="pk-result-head">
        <Button className="balance-back" onClick={onBack}>{t("common.back")}</Button>
      </div>

      {match?.status !== "finished" || !result ? (
        <Card className="pk-result-card pk-result-card--waiting">
          <h2 className="pk-result-title">{t("pk.resultTitle")}</h2>
          <div className="pk-result-waiting" role="status">
            <span className="spinner" aria-hidden="true"></span>
            <p>{t("pk.waitingForOpponent", { name: opponentName })}</p>
            <p className="pk-result-scores">{selfName}: {selfScore} · {opponentName}: {opponentScore}</p>
          </div>
        </Card>
      ) : (
        <PageCarousel
          className="pk-result-carousel"
          frameClassName="pk-result-card"
          ariaLabel={t("pk.resultTitle")}
          pageLabels={[t("pk.resultTitle"), t("pk.breakdownTitle")]}
          prevLabel={t("carousel.prev")}
          nextLabel={t("carousel.next")}
        >
          {summary}
          <PkScoreBreakdown
            result={result}
            self={{ id: user?.id, name: selfName }}
            opponent={{ id: opponent.id, name: opponentName }}
          />
        </PageCarousel>
      )}
    </section>
  )
}
