// React
import { useEffect, useMemo, useRef, useState } from "react"

// Utils
import {
  buildListPayload,
  createWorkoutList,
  createWorkoutListWithExercises,
  deleteWorkoutList,
  fetchWorkoutLists,
  renameWorkoutList,
} from "../lib/index.js"
import { normalizeLang } from "../utils/index.js"

/**
 * Workout list state and list-level CRUD. A generation counter protects a
 * freshly generated signup plan from older in-flight list reads.
 */
export const useWorkoutLists = ({
  authenticated,
  exercises,
  goLogin,
  saveTarget,
  showError,
  translate,
  language,
  setJournalFilterListId,
}) => {
  // State
  const [workoutLists, setWorkoutLists] = useState([])
  const [editingListId, setEditingListId] = useState(null)
  const listsGenerationRef = useRef(0)

  useEffect(() => {
    if (!authenticated) return
    const generation = ++listsGenerationRef.current
    fetchWorkoutLists()
      .then((lists) => {
        // A signup may be seeding starter lists; ignore older reads so they
        // cannot overwrite the freshly generated plan.
        if (generation === listsGenerationRef.current) setWorkoutLists(lists)
      })
      .catch((err) => {
        console.error("Failed to load workout lists", err)
        showError(translate("errors.loadLists"))
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated])

  // Values
  const editingList = useMemo(
    () => workoutLists.find((l) => l.id === editingListId) || null,
    [workoutLists, editingListId],
  )

  // Actions
  const replaceList = (updated) => {
    setWorkoutLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)))
  }

  const findListByNameInsensitive = (name, ignoreId = null) => {
    const lowered = name.trim().toLowerCase()
    return workoutLists.find((l) => l.id !== ignoreId && l.name.toLowerCase() === lowered) || null
  }

  const resolveCreateConflict = (trimmed, serverExisting, { silentExact = false, ignoreId = null } = {}) => {
    const existing = serverExisting
      ? workoutLists.find((l) => l.id === serverExisting.id) || {
          id: serverExisting.id,
          name: serverExisting.name,
        }
      : findListByNameInsensitive(trimmed, ignoreId)
    if (!existing) return null
    if (existing.name === trimmed) {
      if (!silentExact) showError(translate("errors.nameExists", { name: existing.name }))
      return { status: "duplicate", existing }
    }
    return { status: "conflict", existing, proposed: trimmed }
  }

  const handleCreateList = async (name) => {
    if (!authenticated) {
      goLogin()
      return { status: "auth" }
    }
    const trimmed = typeof name === "string" ? name.trim() : ""
    if (!trimmed) return { status: "empty" }
    const clientExisting = findListByNameInsensitive(trimmed)
    if (clientExisting) {
      const conflict = resolveCreateConflict(trimmed, null)
      if (conflict) return conflict
    }
    try {
      const list = await createWorkoutList(trimmed)
      setWorkoutLists((prev) => [list, ...prev])
      return { status: "created", list }
    } catch (err) {
      console.error(err)
      if (err?.status === 409) {
        const conflict = resolveCreateConflict(trimmed, err.existing || null)
        if (conflict) return conflict
      }
      showError(err?.status === 409 ? err.message : translate("errors.createList"))
      return { status: "error" }
    }
  }

  const handleCreateListFromSave = async (name) => {
    if (!authenticated) {
      goLogin()
      return { status: "auth" }
    }
    const trimmed = typeof name === "string" ? name.trim() : ""
    if (!trimmed) return { status: "empty" }
    const clientExisting = findListByNameInsensitive(trimmed)
    if (clientExisting) {
      // Save flow: exact duplicates auto-add silently (no toast, no question).
      const conflict = resolveCreateConflict(trimmed, null, { silentExact: true })
      if (conflict) return conflict
    }
    try {
      const list = await createWorkoutList(trimmed, saveTarget?.id)
      setWorkoutLists((prev) => [list, ...prev])
      return { status: "created", list, id: list.id }
    } catch (err) {
      console.error(err)
      if (err?.status === 409) {
        const conflict = resolveCreateConflict(trimmed, err.existing || null, { silentExact: true })
        if (conflict) return conflict
      }
      showError(err?.status === 409 ? err.message : translate("errors.createList"))
      return { status: "error" }
    }
  }

  // Add a preset as a new workout list. ProgramsView passes a resolved preset
  // (exercises live in slots), so build the same payload signup uses and seed
  // the whole sequence — with sets/reps/rest — in one batch request.
  const handleAddPreset = async (preset) => {
    if (!authenticated) {
      goLogin()
      return null
    }
    try {
      const { name, exercises: seeded } = buildListPayload(preset, exercises, {
        lang: normalizeLang(language),
      })
      if (!name || seeded.length === 0) return null
      const list = await createWorkoutListWithExercises(name, seeded)
      setWorkoutLists((prev) => [list, ...prev])
      return list
    } catch (err) {
      console.error("handleAddPreset failed", err)
      showError(err?.message || translate("errors.createList"))
      return null
    }
  }

  const handleRenameList = async (id, newName, { checkConflict = false, ignoreId = null } = {}) => {
    const trimmed = typeof newName === "string" ? newName.trim() : ""
    if (!trimmed) return null
    if (checkConflict) {
      const conflict = resolveCreateConflict(trimmed, null, {
        silentExact: true,
        ignoreId,
      })
      if (conflict) return conflict
    }
    try {
      const updated = await renameWorkoutList(id, trimmed)
      replaceList(updated)
      return updated
    } catch (err) {
      console.error(err)
      showError(err?.message || translate("errors.renameList"))
      return null
    }
  }

  const handleRemoveList = async (id) => {
    try {
      await deleteWorkoutList(id)
      setWorkoutLists((prev) => prev.filter((l) => l.id !== id))
      setEditingListId((prev) => (prev === id ? null : prev))
      // Sessions survive in the journal; drop a stale journal filter.
      setJournalFilterListId((prev) => (prev === id ? "all" : prev))
    } catch (err) {
      console.error(err)
      showError(translate("errors.deleteList"))
    }
  }

  return {
    workoutLists,
    setWorkoutLists,
    editingListId,
    setEditingListId,
    listsGenerationRef,
    editingList,
    replaceList,
    handleCreateList,
    handleCreateListFromSave,
    handleAddPreset,
    handleRenameList,
    handleRemoveList,
  }
}
