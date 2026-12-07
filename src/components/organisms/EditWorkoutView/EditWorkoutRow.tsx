// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, GifFrame } from "../../atoms/index"
import { formatRestSecs, ReorderControls, SwipeToDeleteRow } from "../../molecules/index"
import { restEnabledOf, restSecsOf, rirEnabledOf } from "./editWorkoutModel"

// Utils
import { isRirEligible } from "../../../lib/effort"
import { exerciseName, mediaUrl } from "../../../lib/muscles"
import { normalizeLang } from "../../../utils/locale"

import type { WorkoutListExercise } from "../../../types/workout"

/** What one editable row receives. */
export type EditWorkoutRowProps = {
  ex: WorkoutListExercise
  index: number
  total: number
  lifted: boolean
  offset: number
  /** Drag handlers from the list's reorder hook (empty when it cannot reorder). */
  dragProps: Record<string, unknown>
  /** The user turned effort tracking off: hide the RIR control entirely. */
  effortOff: boolean
  editingRestId: WorkoutListExercise["id"] | null
  onMove: (index: number, step: number) => void
  onRequestRemove: (ex: WorkoutListExercise) => void
  onToggleRest: (ex: WorkoutListExercise) => void
  onToggleRir: (ex: WorkoutListExercise) => void
  onOpenRest: (ex: WorkoutListExercise) => void
}

/** One editable row: drag grip, media, name, prescription, rest and effort settings. */
export const EditWorkoutRow = ({
  ex,
  index,
  total,
  lifted,
  offset,
  dragProps,
  effortOff,
  editingRestId,
  onMove,
  onRequestRemove,
  onToggleRest,
  onToggleRir,
  onOpenRest,
}: EditWorkoutRowProps) => {
  const { t, i18n } = useTranslation()
  const secs = restSecsOf(ex)
  const enabled = restEnabledOf(ex)
  const rirOn = rirEnabledOf(ex)
  // A lifted row sits slightly proud of the list; the others spring out of its
  // way (see the transform transition in the CSS).
  const rowTransform = [
    offset ? `translateY(${offset}px)` : null,
    lifted ? "scale(1.03)" : null,
  ].filter(Boolean).join(" ")

  return (
    <SwipeToDeleteRow
      as="li"
      data-drag-index={index}
      className={`edit-workout-row sortable-row${lifted ? " is-lifted" : ""}`}
      style={rowTransform ? { transform: rowTransform } : undefined}
      {...dragProps}
      onDelete={() => onRequestRemove(ex)}
      deleteLabel={t("editWorkout.remove")}
    >
      <ReorderControls
        index={index}
        total={total}
        onNudge={(step: number) => onMove(index, step)}
        gripLabel={t("editWorkout.dragHandle", { name: ex.name })}
        upLabel={t("editWorkout.moveUp", { name: ex.name })}
        downLabel={t("editWorkout.moveDown", { name: ex.name })}
      />

      <div className="edit-workout-row-main">
        {mediaUrl(ex.image) ? (
          <img src={mediaUrl(ex.image)} alt="" loading="lazy" />
        ) : mediaUrl(ex.gif_url) ? (
          <span className="workout-exercise-placeholder" aria-hidden="true">
            <GifFrame src={mediaUrl(ex.gif_url)} />
          </span>
        ) : (
          <span className="workout-exercise-placeholder" aria-hidden="true">💪</span>
        )}
        <span className="workout-exercise-name">
          {exerciseName(
            ex,
            normalizeLang(i18n.language)
          )}
        </span>
        <Button
          variant="icon"
          tone="danger"
          className="edit-workout-row-remove"
          onPointerDown={(e: React.PointerEvent<HTMLButtonElement>) => e.stopPropagation()}
          onClick={() => onRequestRemove(ex)}
          aria-label={t("editWorkout.removeAria", { name: ex.name })}
        >
          ✕
        </Button>
      </div>

      {(ex.prescribedSets != null || ex.prescribedReps) && (
        <p className="edit-workout-rx">
          <span aria-hidden="true">🎯 </span>
          {t("editWorkout.prescribed", {
            sets: ex.prescribedSets ?? "–",
            reps: ex.prescribedReps ?? "",
          })}
        </p>
      )}

      {/* No pointerdown guard here: the row's swipe owns horizontal pulls, so the
          settings block can start the reveal too. */}
      <div className="edit-workout-settings">
        <div className="edit-workout-timer">
          <span className="edit-workout-timer-label">{t("editWorkout.rest")}</span>

          <button
            type="button"
            className={`rest-toggle ${enabled ? "is-on" : ""}`}
            onClick={() => onToggleRest(ex)}
            aria-pressed={enabled}
            aria-label={
              enabled ? t("editWorkout.restTitleOn") : t("editWorkout.restTitleOff")
            }
            title={
              enabled ? t("editWorkout.restTitleOn") : t("editWorkout.restTitleOff")
            }
          >
            <span aria-hidden="true">⏱</span>
          </button>

          {/* Trigger: opens the bottom-sheet picker. */}
          <button
            type="button"
            className={`rest-time-display ${enabled ? "is-on" : ""}`}
            onClick={() => onOpenRest(ex)}
            aria-haspopup="dialog"
            aria-expanded={editingRestId === ex.id}
            aria-label={t("editWorkout.restFor", { name: ex.name })}
          >
            <span className="rest-time-value">
              {enabled ? formatRestSecs(secs) : t("editWorkout.restOff")}
            </span>
          </button>
        </div>

        {!effortOff && (
          <div className="edit-workout-rir">
            {isRirEligible(ex) ? (
              <>
                <button
                  type="button"
                  className={`rir-toggle ${rirOn ? "is-on" : ""}`}
                  onClick={() => onToggleRir(ex)}
                  aria-pressed={rirOn}
                  title={
                    rirOn ? t("editWorkout.effortAriaOn") : t("editWorkout.effortAriaOff")
                  }
                >
                  {rirOn ? t("editWorkout.effortOn") : t("editWorkout.effortOff")}
                </button>
                {rirOn && <p className="rir-hint">{t("editWorkout.effortHint")}</p>}
              </>
            ) : (
              <p className="rir-hint">{t("editWorkout.effortNotEligible")}</p>
            )}
          </div>
        )}
      </div>
    </SwipeToDeleteRow>
  )
}
