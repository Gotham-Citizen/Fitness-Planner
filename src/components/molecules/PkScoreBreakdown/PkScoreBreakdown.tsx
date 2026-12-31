// React
import { useId } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Utils
import { formatDuration } from "../../../lib/index"

// Types
import type { PkResult, PkScoreExercise } from "../../../types/index"

// Styles
import "./PkScoreBreakdown.css"

const pointsText = (value?: number) => `+${Math.round(value || 0)}`

type PkRow = {
  name: string | null
  self: PkScoreExercise | null
  opponent: PkScoreExercise | null
}

/** One row per exercise id, so a movement both lifters logged appears once. */
const mergeExercises = (
  selfExercises: PkScoreExercise[] = [],
  opponentExercises: PkScoreExercise[] = [],
) => {
  const rows = new Map<string, PkRow>()
  for (const exercise of selfExercises) {
    rows.set(String(exercise.exerciseId), { name: exercise.name || null, self: exercise, opponent: null })
  }
  for (const exercise of opponentExercises) {
    const key = String(exercise.exerciseId)
    const row = rows.get(key) || { name: null, self: null, opponent: null }
    row.name = row.name || exercise.name || null
    row.opponent = exercise
    rows.set(key, row)
  }
  return [...rows.entries()].map(([key, row]) => ({ key, ...row }))
}

/** One side of the comparison: the id keys the breakdown, the name labels it. */
type PkSide = { id?: string | number | null; name?: string | null }

export type PkScoreBreakdownProps = {
  /** The finished match's score blob; it carries the per-player breakdown. */
  result?: PkResult | null
  self: PkSide
  opponent: PkSide
}

/** Both lifters' server-calculated PK score in a single comparison. */
export const PkScoreBreakdown = ({ result, self, opponent }: PkScoreBreakdownProps) => {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  // The breakdown is keyed by player id; a side without one has no detail row.
  const selfId = self?.id == null ? null : String(self.id)
  const opponentId = opponent?.id == null ? null : String(opponent.id)
  const selfDetail = selfId == null ? undefined : result?.breakdown?.[selfId]
  const opponentDetail = opponentId == null ? undefined : result?.breakdown?.[opponentId]

  if (!selfDetail || !opponentDetail) return null

  const exercises = mergeExercises(selfDetail.exercises, opponentDetail.exercises)

  return (
    <section className="pk-breakdown" aria-labelledby={titleId}>
      <h3 className="pk-breakdown-title" id={titleId}>{t("pk.breakdownTitle")}</h3>

      <table className="pk-breakdown-table">
        <caption className="visually-hidden">{t("pk.breakdownTitle")}</caption>
        <thead>
          <tr>
            <td className="pk-breakdown-corner" />
            <th scope="col">{t("pk.you")}</th>
            <th scope="col">{opponent.name}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">{t("pk.duration")}</th>
            <td>{formatDuration(selfDetail.durationMs || 0, i18n.language)}</td>
            <td>{formatDuration(opponentDetail.durationMs || 0, i18n.language)}</td>
          </tr>
          <tr>
            <th scope="row">{t("pk.volume")}</th>
            <td>{Math.round(selfDetail.totalVolumeKg || 0)} kg</td>
            <td>{Math.round(opponentDetail.totalVolumeKg || 0)} kg</td>
          </tr>
        </tbody>
      </table>

      {exercises.length > 0 ? (
        <div className="pk-breakdown-exercises">
          <div className="pk-breakdown-columns" aria-hidden="true">
            <span>{t("pk.exercise")}</span>
            <span>{t("pk.you")}</span>
            <span>{opponent.name}</span>
          </div>
          <ul className="pk-breakdown-list">
            {exercises.map((row) => (
              <li key={row.key}>
                <details className="pk-breakdown-row">
                  <summary className="pk-breakdown-summary">
                    <span className="pk-breakdown-name">
                      <span className="pk-breakdown-chevron" aria-hidden="true">▸</span>
                      {row.name || "?"}
                    </span>
                    <span className={`pk-breakdown-points${row.self ? "" : " is-empty"}`}>
                      <span className="visually-hidden">{t("pk.you")} </span>{pointsText(row.self?.points)}
                      <span className="visually-hidden"> {t("pk.points")}</span>
                    </span>
                    <span className={`pk-breakdown-points${row.opponent ? "" : " is-empty"}`}>
                      <span className="visually-hidden">{opponent.name} </span>{pointsText(row.opponent?.points)}
                      <span className="visually-hidden"> {t("pk.points")}</span>
                    </span>
                  </summary>
                  <div className="pk-breakdown-detail">
                    {[
                      { key: "self", label: t("pk.you"), entry: row.self },
                      { key: "opponent", label: opponent.name, entry: row.opponent },
                    ].map((side) => (
                      <div key={side.key} className="pk-breakdown-detail-cell">
                        <span className="pk-breakdown-detail-label">{side.label}</span>
                        <span className="pk-breakdown-detail-value">
                          {side.entry
                            ? `${t("pk.estimated1Rm")}: ${Math.round(side.entry.estimated1RmKg || 0)} kg · ${t("pk.volume")}: ${Math.round(side.entry.volumeKg || 0)} kg`
                            : "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="pk-breakdown-note">{t("pk.scoringNote")}</p>
    </section>
  )
}
