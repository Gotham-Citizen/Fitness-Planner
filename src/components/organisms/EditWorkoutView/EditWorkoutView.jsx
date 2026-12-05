// React
import { useEffect, useRef, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import { useDragReorder, useMediaQuery } from "../../../hooks/index.js"

// Components
import { Button, GifFrame, HoldToDeleteButton, Snackbar } from "../../atoms/index.js"
import { EditWorkoutHeader, formatRestSecs, ReorderControls, RestTimePicker, SwipeToDeleteRow } from "../../molecules/index.js"

// Utils
import { isRirEligible } from "../../../lib/effort.js"
import { exerciseName, mediaUrl } from "../../../lib/muscles.js"
import { normalizeLang } from "../../../utils/locale.js"

// Styles
import "./EditWorkoutView.css"

const EMPTY = []
const NO_PROPS = {}

/* Back swipe: the panel follows a drag that starts at the left edge and closes
   when it passes half the width, otherwise it springs back. */
const SWIPE_EDGE_PX = 24
const SWIPE_START_PX = 6
const SWIPE_CANCEL_PX = 24
const SWIPE_SETTLE_MS = 220
/* A removed row leaves at once, but the exercise is only dropped from the plan
   when this undo window closes. */
const UNDO_MS = 5000

const restSecsOf = (ex) => {
  const n = Number(ex?.restSecs)
  return Number.isFinite(n) ? Math.min(1800, Math.max(5, Math.round(n))) : 60
}
const restEnabledOf = (ex) =>
  ex?.restEnabled === undefined ? true : Boolean(ex.restEnabled)
const rirEnabledOf = (ex) =>
  ex?.rirEnabled === undefined ? false : Boolean(ex.rirEnabled)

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
}) => {
  const { t, i18n } = useTranslation()
  const [editingRestId, setEditingRestId] = useState(null)
  const [pendingDelete, setPendingDelete] = useState(null)
  const pendingRef = useRef(null)
  // The handler identity may change between renders; the timer and the cleanup
  // must still call the latest one.
  const removeRef = useRef(onRemoveExercise)

  useEffect(() => {
    removeRef.current = onRemoveExercise
  }, [onRemoveExercise])

  // Leaving the page commits any deletion still inside its undo window.
  useEffect(() => () => {
    const pending = pendingRef.current
    if (!pending) return
    window.clearTimeout(pending.timer)
    pendingRef.current = null
    removeRef.current?.(pending.listId, pending.exerciseId)
  }, [])

  const effortOff = effortScale === "off"
  const pageRef = useRef(null)
  const dragRef = useRef(null)
  // Below 1024px the grip is gone: a held press lifts the row instead.
  const holdToDrag = useMediaQuery("(max-width: 1023.98px)")

  const resetDragStyles = (page) => {
    if (!page) return
    page.classList.remove("is-swiping")
    page.style.transition = ""
    page.style.transform = ""
  }

  const handleSwipeDown = (event) => {
    if (event.button != null && event.button > 0) return
    if (event.clientX > SWIPE_EDGE_PX) return
    // Rows own their pointer drags (reorder) and buttons own their taps.
    if (event.target.closest?.("button, a, input, textarea, select, [role='button'], .sortable-row")) return
    dragRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      active: false,
    }
  }

  const handleSwipeMove = (event) => {
    const drag = dragRef.current
    const page = pageRef.current
    if (!drag || !page || event.pointerId !== drag.id) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.active) {
      if (Math.abs(dy) > SWIPE_CANCEL_PX && Math.abs(dy) > Math.abs(dx)) {
        dragRef.current = null
        return
      }
      if (dx < SWIPE_START_PX || Math.abs(dx) < Math.abs(dy)) return
      drag.active = true
      page.classList.add("is-swiping")
    }
    drag.dx = Math.max(0, dx)
    page.style.transform = `translate3d(${drag.dx}px, 0, 0)`
  }

  const handleSwipeUp = (event) => {
    const drag = dragRef.current
    if (!drag || (event && event.pointerId !== drag.id)) return
    dragRef.current = null
    const page = pageRef.current
    if (!drag.active || !page) return
    const width = page.clientWidth || window.innerWidth || 1
    const commit = drag.dx > width / 2 && event?.type !== "pointercancel"
    const reduced = typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    page.classList.remove("is-swiping")
    if (reduced) {
      resetDragStyles(page)
      if (commit) onClose?.()
      return
    }
    page.style.transition = `transform ${SWIPE_SETTLE_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`
    page.style.transform = commit ? "translate3d(100%, 0, 0)" : ""
    window.setTimeout(() => {
      if (commit) {
        resetDragStyles(page)
        onClose?.()
      } else {
        page.style.transition = ""
      }
    }, SWIPE_SETTLE_MS)
  }

  // Drag-to-reorder. Hook order is kept unconditional so it survives the
  // early return below.
  const canReorder = list != null && list.exercises.length > 1
  const { liftedIndex, offsetFor, handleProps, move } = useDragReorder({
    items: canReorder ? list.exercises : EMPTY,
    onDrop: (next) => onReorderExercises?.(list.id, next.map((ex) => ex.id)),
    disabled: !canReorder,
    longPressMs: holdToDrag ? 320 : 0,
  })

  if (!list) return null

  const commitPendingDelete = () => {
    const pending = pendingRef.current
    if (!pending) return
    window.clearTimeout(pending.timer)
    pendingRef.current = null
    setPendingDelete(null)
    removeRef.current?.(pending.listId, pending.exerciseId)
  }

  // The row leaves the list at once, but onRemoveExercise only runs when the
  // undo window closes; Undo just drops the pending delete.
  const requestRemove = (ex) => {
    // One undo window at a time: an earlier delete commits as this one starts.
    commitPendingDelete()
    const timer = window.setTimeout(() => {
      const pending = pendingRef.current
      if (!pending) return
      pendingRef.current = null
      setPendingDelete(null)
      removeRef.current?.(pending.listId, pending.exerciseId)
    }, UNDO_MS)
    pendingRef.current = { listId: list.id, exerciseId: ex.id, timer }
    setPendingDelete(ex.id)
  }

  const undoRemove = () => {
    const pending = pendingRef.current
    if (!pending) return
    window.clearTimeout(pending.timer)
    pendingRef.current = null
    setPendingDelete(null)
  }

  // The pending row is hidden until the delete is committed or undone.
  const visibleExercises = pendingDelete
    ? list.exercises.filter((ex) => ex.id !== pendingDelete)
    : list.exercises

  const handleToggleRest = (ex) =>
    onUpdateSettings?.(list.id, ex.id, { restEnabled: !restEnabledOf(ex) })

  const handleToggleRir = (ex) =>
    onUpdateSettings?.(list.id, ex.id, { rirEnabled: !rirEnabledOf(ex) })

  const openRest = (ex) => {
    if (!restEnabledOf(ex)) {
      onUpdateSettings?.(list.id, ex.id, { restEnabled: true })
    }
    setEditingRestId(ex.id)
  }

  const activeEx = editingRestId
    ? list.exercises.find((e) => e.id === editingRestId)
    : null

  return (
    <div
      ref={pageRef}
      className="edit-workout-page"
      role="region"
      aria-labelledby="edit-workout-title"
      onPointerDown={handleSwipeDown}
      onPointerMove={handleSwipeMove}
      onPointerUp={handleSwipeUp}
      onPointerCancel={handleSwipeUp}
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

        {list.exercises.length === 0 ? (
          <p className="workout-list-empty edit-workout-empty">{t("editWorkout.empty")}</p>
        ) : (
          <ul className="edit-workout-list">
            {visibleExercises.map((ex, index) => {
              const secs = restSecsOf(ex)
              const enabled = restEnabledOf(ex)
              const rirOn = rirEnabledOf(ex)
              const lifted = canReorder && liftedIndex === index
              const offset = canReorder ? offsetFor(index) : 0
              // A lifted row sits slightly proud of the list; the others spring
              // out of its way (see the transform transition in the CSS).
              const rowTransform = [
                offset ? `translateY(${offset}px)` : null,
                lifted ? "scale(1.03)" : null,
              ].filter(Boolean).join(" ")
              return (
                <SwipeToDeleteRow
                  key={ex.id}
                  as="li"
                  data-drag-index={index}
                  className={`edit-workout-row sortable-row${lifted ? " is-lifted" : ""}`}
                  style={rowTransform ? { transform: rowTransform } : undefined}
                  {...(canReorder ? handleProps : NO_PROPS)}
                  onDelete={() => requestRemove(ex)}
                  deleteLabel={t("editWorkout.remove")}
                >
                  <ReorderControls
                    index={index}
                    total={list.exercises.length}
                    onNudge={(step) => move(index, step)}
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
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => requestRemove(ex)}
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

                  <div
                    className="edit-workout-settings"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <div className="edit-workout-timer">
                      <span className="edit-workout-timer-label">{t("editWorkout.rest")}</span>

                      <button
                        type="button"
                        className={`rest-toggle ${enabled ? "is-on" : ""}`}
                        onClick={() => handleToggleRest(ex)}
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
                        onClick={() => openRest(ex)}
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
                              onClick={() => handleToggleRir(ex)}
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
            })}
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
          onSelect={(next) => {
            onUpdateSettings?.(list.id, activeEx.id, {
              restSecs: next,
              restEnabled: true,
            })
            setEditingRestId(null)
          }}
          onClose={() => setEditingRestId(null)}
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