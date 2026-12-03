// React
import { useMemo, useRef, useState } from "react"

// Utils
import {
  addExerciseToList,
  removeExerciseFromList,
  reorderWorkoutListExercises,
  updateWorkoutExerciseSettings,
} from "../lib/index.js"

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
}) => {
  // State
  const [pendingAddList, setPendingAddList] = useState(null)
  const [lastAdded, setLastAdded] = useState(null)
  // Ids with an add/remove request in flight: a second tap while the first
  // round-trip is pending is ignored, so a movement can never be added twice.
  const savingIdsRef = useRef(new Set())

  // Values
  const pendingAddExerciseIds = useMemo(() => {
    if (!pendingAddList) return new Set()
    const target = workoutLists.find((l) => l.id === pendingAddList.id)
    if (!target) return new Set()
    return new Set(target.exercises.map((ex) => ex.id))
  }, [pendingAddList, workoutLists])

  // Actions
  const handleStartAddExercise = (list) => {
    setPendingAddList({ id: list.id, name: list.name })
    setLastAdded(null)
    openPlannerExercises()
    setSelectedExercise(null)
  }

  const handleEditWorkout = (list) => {
    setEditingListId(list.id)
  }

  const handleCloseEditWorkout = () => {
    setEditingListId(null)
  }

  const handleEditAddExercise = (list) => {
    setEditingListId(list.id)
    handleStartAddExercise(list)
  }

  const handleCancelAddExercise = () => {
    setPendingAddList(null)
    setLastAdded(null)
  }

  const handleFinishAddExercise = () => {
    setPendingAddList(null)
    setLastAdded(null)
    setView("workouts")
    setSelectedExercise(null)
  }

  const handleUpdateWorkoutSettings = async (listId, exerciseId, settings) => {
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

  const handleAddExerciseToList = async (listId, exerciseId) => {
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
  const handleReorderExercises = async (listId, order) => {
    const previous = workoutLists
    setWorkoutLists((prev) =>
      prev.map((list) => {
        if (list.id !== listId) return list
        const byId = new Map(list.exercises.map((ex) => [ex.id, ex]))
        const reordered = order.map((id) => byId.get(id)).filter(Boolean)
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
      setLastAdded({ exercise: selectedExercise })
    }
  }

  const handleCardSave = async (exercise) => {
    if (!authenticated) {
      goLogin()
      return
    }
    if (!pendingAddList || !workoutLists.some((l) => l.id === pendingAddList.id)) {
      setSaveTarget(exercise)
      return
    }
    if (savingIdsRef.current.has(exercise.id)) return
    savingIdsRef.current.add(exercise.id)
    try {
      // The card button toggles: a movement already in the list is removed,
      // leaving the remaining rows in their existing order.
      if (pendingAddExerciseIds.has(exercise.id)) {
        try {
          const updated = await removeExerciseFromList(pendingAddList.id, exercise.id)
          if (updated) replaceList(updated)
          setLastAdded(null)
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
          setLastAdded({ exercise })
        }
      } catch (err) {
        console.error(err)
        showError(translate("errors.addExercise"))
      }
    } finally {
      savingIdsRef.current.delete(exercise.id)
    }
  }

  const handleAddToList = async (listId) => {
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

  const handleRemoveExercise = async (listId, exerciseId) => {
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
    lastAdded,
    setLastAdded,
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
