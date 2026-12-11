// React
import { useEffect, useRef, useState } from "react"

// Components
import { ROW_EXIT_MS, UNDO_MS } from "./editWorkoutModel"

// Utils
import type { Exercise } from "../../../types/exercise"
import type { WorkoutList } from "../../../types/workout"

/** A removed exercise whose window is still open. */
type PendingDelete = {
  listId: WorkoutList["id"]
  exerciseId: Exercise["id"]
  timer: number
}

/** Reduced motion drops the slide-out; the row leaves on the next frame. */
const exitMs = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : ROW_EXIT_MS

/**
 * Deferred deletion with a five-second undo window. The row plays its slide-out
 * first (`leavingId`, still rendered by the list), then leaves the list; the
 * exercise is only dropped from the plan when the undo window closes (or the
 * page unmounts), and Undo just drops the pending delete.
 */
export const usePendingDelete = (
  onRemoveExercise?: (listId: WorkoutList["id"], exerciseId: Exercise["id"]) => void,
) => {
  const [pendingDelete, setPendingDelete] = useState<Exercise["id"] | null>(null)
  // The row that is sliding out right now; the list still renders it.
  const [leavingId, setLeavingId] = useState<Exercise["id"] | null>(null)
  const pendingRef = useRef<PendingDelete | null>(null)
  const leavingRef = useRef<PendingDelete | null>(null)
  // The handler identity may change between renders; the timer and the cleanup
  // must still call the latest one.
  const removeRef = useRef(onRemoveExercise)

  useEffect(() => {
    removeRef.current = onRemoveExercise
  }, [onRemoveExercise])

  // Leaving the page commits anything still animating or inside its undo window.
  useEffect(() => () => {
    const leaving = leavingRef.current
    if (leaving) {
      window.clearTimeout(leaving.timer)
      leavingRef.current = null
      removeRef.current?.(leaving.listId, leaving.exerciseId)
    }
    const pending = pendingRef.current
    if (!pending) return
    window.clearTimeout(pending.timer)
    pendingRef.current = null
    removeRef.current?.(pending.listId, pending.exerciseId)
  }, [])

  const commitPendingDelete = () => {
    const pending = pendingRef.current
    if (!pending) return
    window.clearTimeout(pending.timer)
    pendingRef.current = null
    setPendingDelete(null)
    removeRef.current?.(pending.listId, pending.exerciseId)
  }

  // A row that is still sliding out commits without an undo window.
  const commitLeaving = () => {
    const leaving = leavingRef.current
    if (!leaving) return
    window.clearTimeout(leaving.timer)
    leavingRef.current = null
    setLeavingId(null)
    removeRef.current?.(leaving.listId, leaving.exerciseId)
  }

  const startUndoWindow = (listId: WorkoutList["id"], exerciseId: Exercise["id"]) => {
    const timer = window.setTimeout(commitPendingDelete, UNDO_MS)
    pendingRef.current = { listId, exerciseId, timer }
    setPendingDelete(exerciseId)
  }

  // One undo window at a time: an earlier delete commits as this one starts.
  const requestRemove = (listId: WorkoutList["id"], exerciseId: Exercise["id"]) => {
    commitPendingDelete()
    commitLeaving()
    const delay = exitMs()
    if (!delay) {
      startUndoWindow(listId, exerciseId)
      return
    }
    const timer = window.setTimeout(() => {
      leavingRef.current = null
      setLeavingId(null)
      startUndoWindow(listId, exerciseId)
    }, delay)
    leavingRef.current = { listId, exerciseId, timer }
    setLeavingId(exerciseId)
  }

  const undoRemove = () => {
    const pending = pendingRef.current
    if (!pending) return
    window.clearTimeout(pending.timer)
    pendingRef.current = null
    setPendingDelete(null)
  }

  return { pendingDelete, leavingId, requestRemove, undoRemove }
}
