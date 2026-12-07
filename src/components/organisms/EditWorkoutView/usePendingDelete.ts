// React
import { useEffect, useRef, useState } from "react"

// Components
import { UNDO_MS } from "./editWorkoutModel"

// Utils
import type { Exercise } from "../../../types/exercise"
import type { WorkoutList } from "../../../types/workout"

/** A removed exercise whose window is still open. */
type PendingDelete = {
  listId: WorkoutList["id"]
  exerciseId: Exercise["id"]
  timer: number
}

/**
 * Deferred deletion with a five-second undo window. The row leaves the list at
 * once; the exercise is only dropped from the plan when the window closes (or
 * the page unmounts), and Undo just drops the pending delete.
 */
export const usePendingDelete = (
  onRemoveExercise?: (listId: WorkoutList["id"], exerciseId: Exercise["id"]) => void,
) => {
  const [pendingDelete, setPendingDelete] = useState<Exercise["id"] | null>(null)
  const pendingRef = useRef<PendingDelete | null>(null)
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

  const commitPendingDelete = () => {
    const pending = pendingRef.current
    if (!pending) return
    window.clearTimeout(pending.timer)
    pendingRef.current = null
    setPendingDelete(null)
    removeRef.current?.(pending.listId, pending.exerciseId)
  }

  // One undo window at a time: an earlier delete commits as this one starts.
  const requestRemove = (listId: WorkoutList["id"], exerciseId: Exercise["id"]) => {
    commitPendingDelete()
    const timer = window.setTimeout(commitPendingDelete, UNDO_MS)
    pendingRef.current = { listId, exerciseId, timer }
    setPendingDelete(exerciseId)
  }

  const undoRemove = () => {
    const pending = pendingRef.current
    if (!pending) return
    window.clearTimeout(pending.timer)
    pendingRef.current = null
    setPendingDelete(null)
  }

  return { pendingDelete, requestRemove, undoRemove }
}
