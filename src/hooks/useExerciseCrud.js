// React
import { useState } from "react"

// Utils
import { createExercise, deleteExercise, fetchWorkoutLists, updateExercise } from "../lib/index.js"

/**
 * Create/update/delete for custom exercises, including the "create while
 * editing a workout" flow that adds the new movement to that list directly.
 */
export const useExerciseCrud = ({
  authenticated,
  setExercises,
  workoutLists,
  setWorkoutLists,
  addExerciseToList,
  goLogin,
  openPlannerExercises,
  setSelected,
  setSelectedExercise,
}) => {
  // State
  const [showCustomForm, setShowCustomForm] = useState(false)
  const [customFormListId, setCustomFormListId] = useState(null)

  // Actions
  const handleCreateExercise = async ({ name, category, target, equipment, gifUrl, instructionSteps,
    instructions,
    instructionsLang, }) => {
    if (!authenticated) {
      goLogin()
      return null
    }
    const ex = await createExercise({ name, category, target, equipment, gifUrl, instructionSteps, instructions, instructionsLang, })
    setExercises((prev) => (prev ? [...prev, ex] : [ex]))
    // Created from inside Edit workout: add straight into that list and stay in the modal.
    if (customFormListId && workoutLists.some((l) => l.id === customFormListId)) {
      setShowCustomForm(false)
      setCustomFormListId(null)
      await addExerciseToList(customFormListId, ex.id)
      return ex
    }
    setShowCustomForm(false)
    setCustomFormListId(null)
    setSelected({ category: ex.category, target: ex.target })
    setSelectedExercise(null)
    openPlannerExercises()
    return ex
  }

  const handleUpdateExercise = async (id, fields) => {
    const updated = await updateExercise(id, fields)
    setExercises((prev) => (prev ? prev.map((ex) => (ex.id === id ? updated : ex)) : prev))
    setSelectedExercise((prev) => (prev && prev.id === id ? updated : prev))
    fetchWorkoutLists().then(setWorkoutLists).catch((err) => console.error("Failed to refresh lists", err))
    return updated
  }

  const handleDeleteExercise = async (id) => {
    await deleteExercise(id)
    setExercises((prev) => (prev ? prev.filter((ex) => ex.id !== id) : prev))
    setSelectedExercise((prev) => (prev && prev.id === id ? null : prev))
    // Server cascades the join rows; drop it from local lists immediately.
    setWorkoutLists((prev) =>
      prev.map((l) => ({ ...l, exercises: l.exercises.filter((ex) => ex.id !== id) })),
    )
  }

  const handleOpenCustomInEdit = (list) => {
    if (!authenticated) {
      goLogin()
      return
    }
    if (!list || !workoutLists.some((l) => l.id === list.id)) return
    setCustomFormListId(list.id)
    setShowCustomForm(true)
  }

  const handleCloseCustomForm = () => {
    setShowCustomForm(false)
    setCustomFormListId(null)
  }

  return {
    showCustomForm,
    setShowCustomForm,
    handleCreateExercise,
    handleUpdateExercise,
    handleDeleteExercise,
    handleOpenCustomInEdit,
    handleCloseCustomForm,
  }
}
