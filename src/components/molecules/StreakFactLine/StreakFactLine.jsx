import { useMemo } from "react"

import { useTranslation } from "react-i18next"

import { streakFactFor } from "../../../lib/streakFacts.js"

import "./StreakFactLine.css"

/**
 * Fun fact unlocked by the total number of workout days, shown on the streak
 * page. Nothing is shown before the first threshold is reached.
 */
export const StreakFactLine = ({ totalDays }) => {
  const { t } = useTranslation()

  const fact = useMemo(() => {
    const facts = t("journal.streakFacts", { returnObjects: true })
    return streakFactFor(totalDays, facts)
  }, [totalDays, t])

  if (!fact) return null

  return <p className="journal-streak-fact">{fact}</p>
}
