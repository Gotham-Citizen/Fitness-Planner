import { useTranslation } from "react-i18next"

import { Button } from "../../atoms/index"

import "./PickBanner.css"

/** What the pick flow hands the banner. */
export type PickBannerProps = {
  /** Target list the movement is being added to. */
  listName: string
  /** The movement just added, once one was picked. */
  addedExerciseName?: string | null
  onDone: () => void
  onCancel: () => void
}

/**
 * Pending-add banner shown while picking an exercise for a list (molecule).
 */
export const PickBanner = ({ listName, addedExerciseName, onDone, onCancel }: PickBannerProps) => {
  const { t } = useTranslation()
  return (
    <div className="pick-banner" role="status">
      <span className="pick-banner-text">
        {t("home.addingTo", { name: listName })}
        {addedExerciseName ? (
          <> {t("home.added", { name: addedExerciseName })}</>
        ) : (
          <> {t("home.addHint")}</>
        )}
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
