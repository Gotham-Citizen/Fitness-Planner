import { useMemo } from "react"

import { useTranslation } from "react-i18next"

import { Button } from "../../atoms/index"

import { computePersonalRecords } from "../../../lib/personalRecords"

import type { Exercise } from "../../../types/exercise"
import type { Session } from "../../../types/workout"

import "./PersonalRecordsCard.css"

/**
 * Personal records card — header only. The full list lives on
 * `PersonalRecordsPage`; clicking "View more" asks the parent to navigate
 * there via `onViewMore`. `sessions` / `exercises` are only used to enable
 * or disable the button.
 */
/** What the personal-records card receives; the list itself is on its own page. */
export type PersonalRecordsCardProps = {
  sessions: Session[]
  exercises: Exercise[]
  onViewMore?: () => void
}

export const PersonalRecordsCard = ({
  sessions,
  exercises,
  onViewMore,
}: PersonalRecordsCardProps) => {
  const { t } = useTranslation()

  const hasAny = useMemo(
    () => computePersonalRecords(sessions, { limit: 1, exercises }).length > 0,
    [sessions, exercises],
  )

  return (
    <div className="balance-card balance-open-card journal-pr-card">
      <div className="balance-open-text">
        <h3>{t("journal.personalRecords")}</h3>
        <p className="panel-subtitle">{t("journal.personalRecordsSub")}</p>
      </div>
      <Button
        variant="primary"
        size="detail-small"
        onClick={() => onViewMore?.()}
        disabled={!hasAny}
      >
        {t("journal.prViewMore")}
      </Button>
    </div>
  )
}