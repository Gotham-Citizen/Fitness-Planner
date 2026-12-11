// Libraries
import { useTranslation } from "react-i18next"

// Components
import { StaggeredEntry } from "../../atoms/index"
import { TileIcon } from "./journalIcons"
import { round1 } from "./journalModel"

// Weekly sets / workouts / bodyweight delta / progressed muscles.
/** The four count-up tiles above the journal calendar. */
export type JournalTilesProps = {
  setsCount: number
  doneCount: number
  /** Null when there is no weigh-in inside the window. */
  delta30: number | null
  deltaCount: number
  progressedCount: number
  weightUnit: string
}

export const JournalTiles = ({
  setsCount,
  doneCount,
  delta30,
  deltaCount,
  progressedCount,
  weightUnit,
}: JournalTilesProps) => {
  const { t } = useTranslation()

  return (
    <StaggeredEntry index={0} step={50}>
      <div className="journal-tiles" role="status">
        <div className="journal-cal-card journal-tile">
          <span className="journal-tile-top"><TileIcon name="sets" /><span>{t("journal.sets")}</span></span>
          <span className="journal-tile-value">{Math.round(setsCount)}</span>
          <span className="journal-tile-sub">{t("journal.setsWeek")}</span>
        </div>
        <div className="journal-cal-card journal-tile">
          <span className="journal-tile-top"><TileIcon name="workouts" /><span>{t("journal.workouts")}</span></span>
          <span className="journal-tile-value">{Math.round(doneCount)}</span>
          <span className="journal-tile-sub">{t("journal.workoutsWeek")}</span>
        </div>
        <div className="journal-cal-card journal-tile">
          <span className="journal-tile-top"><TileIcon name="weight" /><span>{t("journal.bodyWeight")}</span></span>
          <span className="journal-tile-value">{delta30 === null ? "—" : `${deltaCount > 0 ? "+" : ""}${round1(deltaCount)} ${weightUnit}`}</span>
          <span className="journal-tile-sub">{t("journal.in30d")}</span>
        </div>
        <div className="journal-cal-card journal-tile">
          <span className="journal-tile-top"><TileIcon name="progressed" /><span>{t("journal.progressed")}</span></span>
          <span className="journal-tile-value">{Math.round(progressedCount)}</span>
          <span className="journal-tile-sub">{t("journal.progressedSub")}</span>
        </div>
      </div>
    </StaggeredEntry>
  )
}
