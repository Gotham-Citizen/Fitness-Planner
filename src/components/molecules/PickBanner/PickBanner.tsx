import { useTranslation } from "react-i18next"

import { Button, WorkoutListIcon } from "../../atoms/index"

import "./PickBanner.css"

/** What the pick flow hands the banner. */
export type PickBannerProps = {
  /** Target list the movement is being added to. */
  listName: string
  /** Movements already in the list; shown on the icon badge. */
  exerciseCount?: number
  onDone: () => void
  onCancel: () => void
}

/**
 * Pending-add banner shown while picking an exercise for a list (molecule).
 */
export const PickBanner = ({ listName, exerciseCount = 0, onDone, onCancel }: PickBannerProps) => {
  const { t } = useTranslation()
  return (
    <div className="pick-banner" role="status">
      <span className="pick-banner-text">
        {/* Spoken only: the visible banner is just the icon and the name, so
            this says what the pending add is for. */}
        <span className="visually-hidden">{t("home.addingToLabel")}</span>
        {/* The list mark doubles as the landing point of the frame that flies
            out of a movement card (see lib/listFly). */}
        <WorkoutListIcon exerciseCount={exerciseCount} />
        <span className="pick-banner-name">{listName}</span>
      </span>
      <div className="pick-banner-actions">
        <Button onClick={onDone}>
          {t("home.done")}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t("home.cancel")}
        </Button>
      </div>
    </div>
  )
}
