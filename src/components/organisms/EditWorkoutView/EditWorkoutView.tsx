// React
import { useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import { useDragReorder, useMediaQuery } from "../../../hooks/index"

// Components
import { Button, HoldToDeleteButton, Snackbar } from "../../atoms/index"
import { EditWorkoutHeader, formatRestSecs, RestTimePicker } from "../../molecules/index"
// Styles
import type { RenameOptions, RenameResult } from "../../molecules/RenameDialog/RenameDialog"
import type { EditWorkoutSettingsPatch } from "./editWorkoutModel"
import { EMPTY, NO_PROPS, restSecsOf, rirEnabledOf } from "./editWorkoutModel"
import { EditWorkoutRow } from "./EditWorkoutRow"
import { usePendingDelete } from "./usePendingDelete"
import { useSwipeClose } from "./useSwipeClose"

import type { EffortScaleMode, WorkoutList, WorkoutListExercise } from "../../../types/workout"

// Styles
import "./EditWorkoutView.css"

/** What the plan editor receives from the workouts page. */
export type EditWorkoutViewProps = {
  list: WorkoutList | null
  onClose: () => void
  onAddExercise?: (list: WorkoutList) => void
  onCreateCustom?: (list: WorkoutList) => void
  onRemoveExercise?: (listId: string, exerciseId: WorkoutListExercise["id"]) => void
  onUpdateSettings?: (
    listId: string,
    exerciseId: WorkoutListExercise["id"],
    patch: EditWorkoutSettingsPatch,
  ) => unknown
  onReorderExercises?: (listId: string, ids: string[]) => void
  onRenameList?: (
    id: string,
    name: string,
    options?: RenameOptions,
  ) => Promise<RenameResult> | RenameResult
  onRemoveList?: (id: string) => void
  effortScale?: EffortScaleMode
}

/** Plan editor: rename, reorder, delete rows, rest and effort settings. */
export const EditWorkoutView = ({
  list,
  onClose,
  onAddExercise,
  onCreateCustom,
  onRemoveExercise,
  onUpdateSettings,
  onReorderExercises,
  onRenameList,
  onRemoveList,
  effortScale = "rir",
}: EditWorkoutViewProps) => {
  const { t } = useTranslation()
  const [editingRestId, setEditingRestId] = useState<WorkoutListExercise["id"] | null>(null)
  // Leaving the page commits any deletion still inside its undo window.
  const { pendingDelete, leavingId, requestRemove, undoRemove } = usePendingDelete(onRemoveExercise)

  const effortOff = effortScale === "off"
  // Below 1024px the grip is gone: a held press lifts the row instead.
  const holdToDrag = useMediaQuery("(max-width: 1023.98px)")
  const { pageRef, swipeHandlers } = useSwipeClose(onClose)

  // Drag-to-reorder. Hook order is kept unconditional so it survives the
  // early return below.
  const canReorder = list != null && list.exercises.length > 1
  const { liftedIndex, offsetFor, handleProps, move } = useDragReorder<{ id: string | number }>({
    items: canReorder ? list.exercises : EMPTY,
            onDrop: (next: Array<{ id: string | number }>) => {
          if (!list) return
          onReorderExercises?.(list.id, next.map((ex: { id: string | number }) => String(ex.id)))
        },
    disabled: !canReorder,
    longPressMs: holdToDrag ? 320 : 0,
    // With the grip on screen only the grip drags; the row itself stays
    // selectable instead of grabbing every press.
    handleOnly: !holdToDrag,
  })

  if (!list) return null

  const handleToggleRir = (ex: WorkoutListExercise) =>
    onUpdateSettings?.(list.id, ex.id, { rirEnabled: !rirEnabledOf(ex) })

  // The pill opens the sheet; the sheet picks a time (turning rest on) or
  // turns rest off.
  const openRest = (ex: WorkoutListExercise) => setEditingRestId(ex.id)

  const handleRestOff = (ex: WorkoutListExercise) => {
    onUpdateSettings?.(list.id, ex.id, { restEnabled: false })
    setEditingRestId(null)
  }

  // The pending row is hidden until the delete is committed or undone.
  const visibleExercises = pendingDelete
    ? list.exercises.filter((ex: WorkoutListExercise) => ex.id !== pendingDelete)
    : list.exercises

  const activeEx = editingRestId
    ? list.exercises.find((e: WorkoutListExercise) => e.id === editingRestId)
    : null

  return (
    <div
      ref={pageRef}
      className="edit-workout-page"
      role="region"
      aria-labelledby="edit-workout-title"
      {...swipeHandlers}
    >
      <EditWorkoutHeader list={list} onBack={onClose} onRename={onRenameList} />

      <div className="edit-workout-page-body">
        <div className="edit-workout-add-row">
          <Button variant="secondary" onClick={() => onAddExercise?.(list)}>
            {t("editWorkout.addExercise")}
          </Button>
          <Button variant="secondary" onClick={() => onCreateCustom?.(list)}>
            {t("editWorkout.newCustom")}
          </Button>
        </div>

        {visibleExercises.length === 0 ? (
          <p className="workout-list-empty edit-workout-empty">{t("editWorkout.empty")}</p>
        ) : (
          <ul className="edit-workout-list">
            {visibleExercises.map((ex: WorkoutListExercise, index: number) => (
              <EditWorkoutRow
                key={ex.id}
                ex={ex}
                index={index}
                total={list.exercises.length}
                lifted={canReorder && liftedIndex === index}
                offset={canReorder ? offsetFor(index) : 0}
                dragProps={canReorder ? handleProps : NO_PROPS}
                effortOff={effortOff}
                effortScale={effortScale}
                leaving={String(ex.id) === leavingId}
                editingRestId={editingRestId}
                onMove={move}
                onRequestRemove={(target: WorkoutListExercise) => requestRemove(list.id, target.id)}
                onToggleRir={handleToggleRir}
                onOpenRest={openRest}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Footer: hold-to-delete on the left, Done on the right. */}
      <div className="edit-workout-page-footer">
        <HoldToDeleteButton
          variant="ghost"
          tone="danger-text"
          className="edit-workout-delete"
          onConfirm={() => onRemoveList?.(list.id)}
          ariaLabel={t("lists.deleteAria", { name: list.name })}
          title={t("editWorkout.delete")}
        >
          {t("editWorkout.delete")}
        </HoldToDeleteButton>
        <Button onClick={onClose}>
          {t("editWorkout.done")}
        </Button>
      </div>

      {activeEx && (
        <RestTimePicker
          presentation="sheet"
          value={restSecsOf(activeEx)}
          onSelect={(next: number) => {
            onUpdateSettings?.(list.id, activeEx.id, {
              restSecs: next,
              restEnabled: true,
            })
            setEditingRestId(null)
          }}
          onClose={() => setEditingRestId(null)}
          offLabel={t("editWorkout.restOff")}
          onSelectOff={() => handleRestOff(activeEx)}
          ariaLabel={t("editWorkout.restFor", { name: activeEx.name })}
          formatValue={formatRestSecs}
        />
      )}

      {pendingDelete && (
        <Snackbar
          message={t("common.deleted")}
          actionLabel={t("common.undo")}
          onAction={undoRemove}
        />
      )}
    </div>
  )
}
