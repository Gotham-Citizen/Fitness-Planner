// React
import { useState } from "react"

import type { GoLogin, OpenPlannerExercises, Setter, WorkoutListsSetter } from "./types"

// Utils
import { createExercise, deleteExercise, fetchWorkoutLists, updateExercise } from "../lib/index"

import type { Exercise } from "../types/exercise"
import type { WorkoutList } from "../types/workout"

/** The category/target pair the library's filter state is set to. */
export type CatalogSelection = { category: string; target: string }

/** Everything the custom-exercise flows read from the app shell. */
export type ExerciseCrudArgs = {
  authenticated: boolean
  setExercises: Setter<Exercise[] | null>
  workoutLists: WorkoutList[]
  setWorkoutLists: WorkoutListsSetter
  addExerciseToList: (listId: string, exerciseId: string) => Promise<WorkoutList | null>
  goLogin: GoLogin
  openPlannerExercises: OpenPlannerExercises
  setSelected: (selection: CatalogSelection | null) => void
  setSelectedExercise: Setter<Exercise | null>
}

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
}: ExerciseCrudArgs) => {
  // State
  const [showCustomForm, setShowCustomForm] = useState(false)
  const [customFormListId, setCustomFormListId] = useState<string | null>(null)

  // Actions
  const handleCreateExercise = async ({
    name,
    category,
    target,
    equipment,
    gifUrl,
    instructionSteps,
    instructions,
    instructionsLang,
  }: Parameters<typeof createExercise>[0]): Promise<Exercise | null> => {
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
      await addExerciseToList(customFormListId, String(ex.id))
      return ex
    }
    setShowCustomForm(false)
    setCustomFormListId(null)
    // Only a record that carries both filters may drive the selection; an undefined
    // field would otherwise become an empty category/target filter.
    if (ex.category && ex.target) setSelected({ category: ex.category, target: ex.target })
    setSelectedExercise(null)
    openPlannerExercises()
    return ex
  }

  const handleUpdateExercise = async (id: string, fields: Record<string, unknown>): Promise<Exercise> => {
    const updated = await updateExercise(id, fields)
    setExercises((prev) => (prev ? prev.map((ex) => (ex.id === id ? updated : ex)) : prev))
    setSelectedExercise((prev) => (prev && prev.id === id ? updated : prev))
    fetchWorkoutLists().then(setWorkoutLists).catch((err) => console.error("Failed to refresh lists", err))
    return updated
  }

  const handleDeleteExercise = async (id: string): Promise<void> => {
    await deleteExercise(id)
    setExercises((prev) => (prev ? prev.filter((ex) => ex.id !== id) : prev))
    setSelectedExercise((prev) => (prev && prev.id === id ? null : prev))
    // Server cascades the join rows; drop it from local lists immediately.
    setWorkoutLists((prev) =>
      prev.map((l) => ({ ...l, exercises: l.exercises.filter((ex) => ex.id !== id) })),
    )
  }

  const handleOpenCustomInEdit = (list: WorkoutList | null | undefined) => {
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
