// React
import { useMemo, useRef, useState } from "react"

import type { GoLogin, Id, OpenPlannerExercises, Setter, ShowError, Translate, ViewSetter, WorkoutListsSetter } from "./types"

// Utils
import {
  addExerciseToList,
  removeExerciseFromList,
  reorderWorkoutListExercises,
  updateWorkoutExerciseSettings,
} from "../lib/index"

import type { Exercise } from "../types/exercise"
import type { WorkoutList } from "../types/workout"

/** A list as the add-exercise flow needs it: only the id and name matter. */
type ListRef = { id: string; name?: string | null }

/** The per-exercise settings the rest/RIR editor saves. */
export type WorkoutExerciseSettings = {
  restSecs?: number
  restEnabled?: boolean
  rirEnabled?: boolean
  prescribedSets?: number | null
  prescribedReps?: string | null
}

/** Everything the list-exercise flows read from the app shell. */
export type ListExercisesArgs = {
  authenticated: boolean
  goLogin: GoLogin
  workoutLists: WorkoutList[]
  setWorkoutLists: WorkoutListsSetter
  replaceList: (list: WorkoutList) => void
  saveTarget: Exercise | null
  setSaveTarget: Setter<Exercise | null>
  selectedExercise: Exercise | null
  setSelectedExercise: Setter<Exercise | null>
  showError: ShowError
  translate: Translate
  setView: ViewSetter
  setEditingListId: Setter<string | null>
  openPlannerExercises: OpenPlannerExercises
}

/**
 * Adding exercises to a list, plus the pick-banner / save-panel flows and
 * in-list reordering. Mutations are optimistic where the server echoes a
 * full list, with rollback on failure.
 */
export const useListExercises = ({
  authenticated,
  goLogin,
  workoutLists,
  setWorkoutLists,
  replaceList,
  saveTarget,
  setSaveTarget,
  selectedExercise,
  setSelectedExercise,
  showError,
  translate,
  setView,
  setEditingListId,
  openPlannerExercises,
}: ListExercisesArgs) => {
  // State
  const [pendingAddList, setPendingAddList] = useState<{ id: string; name: string } | null>(null)
  // Ids with an add/remove request in flight: a second tap while the first
  // round-trip is pending is ignored, so a movement can never be added twice.
  const savingIdsRef = useRef(new Set<string>())

  // Values
  const pendingAddExerciseIds = useMemo(() => {
    if (!pendingAddList) return new Set<string>()
    const target = workoutLists.find((l) => l.id === pendingAddList.id)
    if (!target) return new Set<string>()
    return new Set(target.exercises.map((ex) => String(ex.id)))
  }, [pendingAddList, workoutLists])

  // Actions
  const handleStartAddExercise = (list: ListRef) => {
    setPendingAddList({ id: list.id, name: list.name ?? "" })
    openPlannerExercises()
    setSelectedExercise(null)
  }

  const handleEditWorkout = (list: WorkoutList) => {
    setEditingListId(list.id)
  }

  const handleCloseEditWorkout = () => {
    setEditingListId(null)
  }

  const handleEditAddExercise = (list: ListRef) => {
    setEditingListId(list.id)
    handleStartAddExercise(list)
  }

  // Leaving the pick flow drops the pending add and the plan editor that
  // opened it, so no editor reopens over the page the user lands on.
  const handleCancelAddExercise = () => {
    setPendingAddList(null)
    setEditingListId(null)
  }

  // Done in the pick banner also closes the plan editor that opened the flow,
  // so the list shows on its own instead of the editor over it.
  const handleFinishAddExercise = () => {
    setPendingAddList(null)
    setEditingListId(null)
    setView("workouts")
    setSelectedExercise(null)
  }

  const handleUpdateWorkoutSettings = async (
    listId: Id,
    exerciseId: Id,
    settings: WorkoutExerciseSettings,
  ) => {
    try {
      const updated = await updateWorkoutExerciseSettings(listId, exerciseId, settings)
      if (updated) replaceList(updated)
      return updated
    } catch (err) {
      console.error(err)
      showError(translate("errors.updateRest"))
      return null
    }
  }

  const handleAddExerciseToList = async (listId: Id, exerciseId: Id) => {
    try {
      const updated = await addExerciseToList(listId, exerciseId)
      if (updated) replaceList(updated)
      return updated
    } catch (err) {
      console.error(err)
      showError(translate("errors.addExercise"))
      return null
    }
  }

  // C2 — persist drag/arrow reorders. Optimistic, rollback on failure.
  const handleReorderExercises = async (listId: string, order: string[]) => {
    const previous = workoutLists
    setWorkoutLists((prev) =>
      prev.map((list) => {
        if (list.id !== listId) return list
        const byId = new Map(list.exercises.map((ex) => [ex.id, ex]))
        const reordered = order
          .map((id) => byId.get(id))
          .filter((ex): ex is WorkoutList["exercises"][number] => Boolean(ex))
        return { ...list, exercises: reordered }
      }),
    )
    try {
      await reorderWorkoutListExercises(listId, order)
    } catch (err) {
      console.error(err)
      showError(err?.message || translate("errors.updateRest"))
      setWorkoutLists(previous)
    }
  }

  const handleSaveDirect = async () => {
    if (!authenticated) {
      goLogin()
      return
    }
    if (!pendingAddList || !selectedExercise) return
    const updated = await handleAddExerciseToList(pendingAddList.id, selectedExercise.id)
    if (updated) {
      const list = updated.name || pendingAddList.name
      setPendingAddList({ id: updated.id, name: list })
    }
  }

  const handleCardSave = async (exercise: Exercise) => {
    if (!authenticated) {
      goLogin()
      return
    }
    if (!pendingAddList || !workoutLists.some((l) => l.id === pendingAddList.id)) {
      setSaveTarget(exercise)
      return
    }
    const savingKey = String(exercise.id)
    if (savingIdsRef.current.has(savingKey)) return
    savingIdsRef.current.add(savingKey)
    try {
      // The card button toggles: a movement already in the list is removed,
      // leaving the remaining rows in their existing order.
      if (pendingAddExerciseIds.has(savingKey)) {
        try {
          const updated = await removeExerciseFromList(pendingAddList.id, exercise.id)
          if (updated) replaceList(updated)
        } catch (err) {
          console.error(err)
          showError(translate("errors.removeExercise"))
        }
        return
      }
      try {
        const updated = await addExerciseToList(pendingAddList.id, exercise.id)
        if (updated) {
          // Keep the list itself in sync: the workouts page reads this state, so
          // without it a movement added from the picker only showed up after a
          // reload.
          replaceList(updated)
          const list = updated.name || pendingAddList.name
          setPendingAddList({ id: updated.id, name: list })
        }
      } catch (err) {
        console.error(err)
        showError(translate("errors.addExercise"))
      }
    } finally {
      savingIdsRef.current.delete(savingKey)
    }
  }

  const handleAddToList = async (listId: string) => {
    if (!authenticated) {
      goLogin()
      return
    }
    if (!saveTarget) return
    try {
      const updated = await addExerciseToList(listId, saveTarget.id)
      if (updated) replaceList(updated)
    } catch (err) {
      console.error(err)
      showError(translate("errors.addExercise"))
    }
  }

  const handleRemoveExercise = async (listId: Id, exerciseId: Id) => {
    try {
      const updated = await removeExerciseFromList(listId, exerciseId)
      if (updated) replaceList(updated)
    } catch (err) {
      console.error(err)
      showError(translate("errors.removeExercise"))
    }
  }

  return {
    pendingAddList,
    setPendingAddList,
    pendingAddExerciseIds,
    handleStartAddExercise,
    handleEditWorkout,
    handleCloseEditWorkout,
    handleEditAddExercise,
    handleCancelAddExercise,
    handleFinishAddExercise,
    handleUpdateWorkoutSettings,
    handleAddExerciseToList,
    handleReorderExercises,
    handleSaveDirect,
    handleCardSave,
    handleAddToList,
    handleRemoveExercise,
  }
}
