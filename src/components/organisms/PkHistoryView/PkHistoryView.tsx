// React
import { useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, Card, HoldToDeleteButton } from "../../atoms"

// Styles
import "./PkHistoryView.css"

/** One side of a match, as embedded in the match record. */
type PkMatchPlayer = {
  id?: string | number | null
  name?: string | null
  email?: string | null
}

/** What the server stored for a scored match. */
type PkMatchResult = {
  winnerId?: string | number | null
  scores?: Record<string, number> | null
}

/** A finished PK match row. */
type PkMatch = {
  id: string | number
  status?: string | null
  finishedAt?: string | null
  creatorId?: string | number | null
  opponent?: PkMatchPlayer | null
  winnerId?: string | number | null
  result?: PkMatchResult | null
}

type PkHistoryViewProps = {
  matches?: PkMatch[]
  user?: { id?: string | number | null } | null
  onOpen?: (id: string | number) => void
  onDelete?: (id: string | number) => Promise<unknown> | void
  onBack?: () => void
}

const formatDate = (value: string | null | undefined, language: string) => {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleDateString(language, { year: "numeric", month: "short", day: "numeric" })
}

/**
 * Finished PK matches, newest first. Each row opens the full result page, so
 * the history never duplicates the result screen's own layout. Deleting a row
 * holds to confirm, like a workout session in the history.
 */
export const PkHistoryView = ({ matches = [], user, onOpen, onDelete, onBack }: PkHistoryViewProps) => {
  const { t, i18n } = useTranslation()
  const [deletingId, setDeletingId] = useState<PkMatch["id"] | null>(null)

  const finished = matches
    .filter((item) => item?.status === "finished")
    .sort((a, b) => (Date.parse(b.finishedAt || "") || 0) - (Date.parse(a.finishedAt || "") || 0))

  return (
    <section className="pk-history-view" aria-label={t("pk.history")}>
      <Button className="balance-back" onClick={onBack}>
        {t("common.back")}
      </Button>

      <Card className="pk-history-card">
        <h2 className="pk-history-title">{t("pk.history")}</h2>

        {finished.length === 0 ? (
          <p className="pk-history-empty">{t("pk.historyEmpty")}</p>
        ) : (
          <ul className="pk-history-list">
            {finished.map((item) => {
              const opponent = item.opponent || {}
              const name = opponent.name || opponent.email || "?"
              const winnerId = item.winnerId || item.result?.winnerId || null
              // Scores are keyed by user id; a missing id simply scores nothing.
              const selfScore = (user?.id != null ? item.result?.scores?.[String(user.id)] : 0) || 0
              const opponentScore = (opponent.id != null ? item.result?.scores?.[String(opponent.id)] : 0) || 0
              const outcome = winnerId ? (winnerId === user?.id ? "historyWin" : "historyLoss") : "historyDraw"
              const tone = !winnerId ? "is-draw" : winnerId === user?.id ? "is-win" : "is-loss"
              const deleting = deletingId === item.id

              return (
                <li key={item.id} className="pk-history-row">
                  <span className="pk-history-avatar" aria-hidden="true">
                    {name.charAt(0).toUpperCase()}
                  </span>
                  <span className="pk-history-identity">
                    <span className="pk-history-head">
                      <span className="pk-history-name">{t("pk.versus", { name })}</span>
                      <span className={`pk-history-outcome ${tone}`}>{t(`pk.${outcome}`)}</span>
                    </span>
                    <span className="pk-history-meta">
                      {formatDate(item.finishedAt, i18n.language)} · {selfScore} : {opponentScore}
                    </span>
                  </span>
                  <span className="pk-history-actions">
                    {onDelete && (
                      <HoldToDeleteButton
                        variant="ghost"
                        tone="danger-text"
                        size="detail-small"
                        onConfirm={async () => {
                          if (deletingId) return
                          setDeletingId(item.id)
                          try {
                            await onDelete(item.id)
                          } finally {
                            setDeletingId(null)
                          }
                        }}
                        disabled={deletingId != null && !deleting}
                        busy={deleting}
                        ariaLabel={t("pk.deleteHistory", { name })}
                        title={t("pk.deleteTitle")}
                      >
                        {deleting ? "…" : t("pk.deleteRecord")}
                      </HoldToDeleteButton>
                    )}
                    <Button
                      variant="secondary"
                      className="pk-history-open"
                      onClick={() => onOpen?.(item.id)}
                    >
                      {t("pk.viewMore")}
                    </Button>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </section>
  )
}
