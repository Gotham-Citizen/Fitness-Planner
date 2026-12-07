// Libraries
import { useTranslation } from "react-i18next"

import { formatWeight, tierClass } from "./summaryFormat"

/** The strength-tier fields a badge shows (a subset of `rankForWeight`). */
export type RankBadgeRank = {
  tier: string
  tableLabel?: string | null
  gender: string
  nextAt: number | null
  progress: number
}

export type RankBadgeProps = {
  rank?: RankBadgeRank | null
  inLbs: boolean
  prefix?: string | null
}

// Strength tier (and distance to the next one) for one lift.
export const RankBadge = ({ rank, inLbs, prefix }: RankBadgeProps) => {
  const { t } = useTranslation()
  if (!rank || rank.tier === "Unranked") return null
  const displayNext = rank.nextAt !== null && rank.nextAt !== undefined
    ? formatWeight(rank.nextAt, inLbs)
    : null
  return (
    <span className="rank-dual">
      {prefix && <span className="rank-gender-tag">{prefix}</span>}
      <span className={tierClass(rank.tier)} title={t("summary.rankTitle", { gender: rank.gender === "male" ? t("summary.male") : t("summary.female"), table: rank.tableLabel })}>
        {rank.tier}
      </span>
      {displayNext !== null && (
        <span className="rank-progress-label">
          {t("summary.toNext", { pct: Math.round(rank.progress * 100), v: displayNext, u: inLbs ? "lbs" : "kg" })}
        </span>
      )}
    </span>
  )
}
