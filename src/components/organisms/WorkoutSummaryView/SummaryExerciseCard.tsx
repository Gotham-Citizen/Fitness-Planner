// Libraries
import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

// Components
import { SetTags } from "../../molecules/index"
import { RankBadge } from "./RankBadge"
import { formatWeight } from "./summaryFormat"

import type { ExerciseMeta } from "../../../lib/exerciseIds"
import { exerciseName } from "../../../lib/muscles"
import { rankForWeight } from "../../../lib/ranks"
// Utils
import type { summarizeSession } from "../../../lib/summary"

import type { SetLike } from "../../../types/workout"

/** One movement's totals, as `summarizeSession` groups them. */
type SummaryExercise = ReturnType<typeof summarizeSession>["perExercise"][number]

/** What one exercise card shows. */
export type SummaryExerciseCardProps = {
  ex: SummaryExercise
  /** The movement's catalogue entry (name and rank table). */
  meta: ExerciseMeta
  /** Heaviest load before this session, in kg. */
  prevMax?: number
  inLbs: boolean
  unit: string
  lang: string
  /** The user picked a gender, so one rank table shows instead of both. */
  specified: boolean
  displayGender: "male" | "female" | null
  formatSetTag: (set: SetLike, index: number) => ReactNode
  showEffort: boolean
}

// One exercise's sets, max and rank(s). With no gender set both standards are
// shown side by side; otherwise the picked standard (and any rank-up) shows.
export const SummaryExerciseCard = ({
  ex,
  meta,
  prevMax,
  inLbs,
  unit,
  lang,
  specified,
  displayGender,
  formatSetTag,
  showEffort,
}: SummaryExerciseCardProps) => {
  const { t } = useTranslation()
  const max = inLbs ? ex.maxLbs : ex.maxKg
  const isNewBest = prevMax !== undefined && ex.maxKg !== null && ex.maxKg > prevMax

  const header = (
    <div className="summary-exercise-header">
      <span className="summary-exercise-name">{exerciseName({ name: ex.name, nameZh: meta.nameZh, nameEs: meta.nameEs }, lang)}</span>
      <span className="summary-exercise-meta">
        {t("summary.setCount", { count: ex.setCount })}
        {max !== null ? ` · ${t("summary.max", { v: max, u: unit })}` : ""}
      </span>
    </div>
  )

  const sets = (
    <div className="history-sets">
      <SetTags
        sets={ex.sets}
        showEffort={showEffort}
        formatSet={formatSetTag}
      />
    </div>
  )

  if (!specified) {
    const rankM = rankForWeight(ex.maxKg, meta, "male")
    const rankF = rankForWeight(ex.maxKg, meta, "female")
    return (
      <div className="summary-exercise-card">
        {header}
        {rankM.tier !== "Unranked" && (
          <div className="rank-row">
            <RankBadge rank={rankM} inLbs={inLbs} prefix={`♂ ${t("summary.male")}`} />
            <RankBadge rank={rankF} inLbs={inLbs} prefix={`♀ ${t("summary.female")}`} />
            {prevMax !== undefined && (
              <span className="rank-prev-best">
                {t("summary.best", { v: formatWeight(prevMax, inLbs), u: unit })}
              </span>
            )}
          </div>
        )}
        {sets}
      </div>
    )
  }

  const rank = rankForWeight(ex.maxKg, meta, displayGender)
  const prevRank = prevMax !== undefined ? rankForWeight(prevMax, meta, displayGender) : null
  const rankedUp = isNewBest && prevRank && rank.tierIndex > prevRank.tierIndex

  return (
    <div className="summary-exercise-card">
      {header}
      {rank.tier !== "Unranked" ? (
        <div className="rank-row">
          <RankBadge rank={rank} inLbs={inLbs} prefix={displayGender === "male" ? `♂ ${t("summary.male")}` : `♀ ${t("summary.female")}`} />
          {rankedUp && (
            <span className="rank-up" role="status">
              {t("summary.rankUp", { a: prevRank.tier, b: rank.tier })}
            </span>
          )}
          {!rankedUp && isNewBest && (
            <span className="rank-new-best" role="status">
              {t("summary.newBest")}
            </span>
          )}
          {!isNewBest && prevMax !== undefined && (
            <span className="rank-prev-best">
              {t("summary.best", { v: formatWeight(prevMax, inLbs), u: unit })}
            </span>
          )}
        </div>
      ) : null}
      {sets}
    </div>
  )
}
