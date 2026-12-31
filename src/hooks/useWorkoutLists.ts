// React
import { useEffect, useMemo, useRef, useState } from "react"

import type { GoLogin, Setter, ShowError, Translate } from "./types"

// Utils
import {
  buildListPayload,
  createWorkoutList,
  createWorkoutListWithExercises,
  deleteWorkoutList,
  fetchWorkoutLists,
  presetName,
  renameWorkoutList,
} from "../lib/index"
import { normalizeLang } from "../utils/index"

import type { Exercise, WorkoutList } from "../types/index"

/** The little a conflict response needs to know about an existing list. */
export type ExistingList = { id: string; name: string }

/** A duplicate the caller must explain, or a rename it may offer. */
export type CreateConflict =
  | { status: "duplicate"; existing: ExistingList }
  | { status: "conflict"; existing: ExistingList; proposed: string }

export type CreateListResult = CreateConflict | { status: "auth" } | { status: "empty" } | { status: "error" }
  | { status: "created"; list: WorkoutList }

export type CreateListFromSaveResult = CreateConflict | { status: "auth" } | { status: "empty" }
  | { status: "error" }
  | { status: "created"; list: WorkoutList; id: string }

/** Everything list CRUD reads from the app shell. */
export type WorkoutListsArgs = {
  authenticated: boolean
  exercises: Exercise[] | null
  goLogin: GoLogin
  saveTarget: Exercise | null
  showError: ShowError
  translate: Translate
  language: string
  setJournalFilterListId: Setter<string>
}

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
}: WorkoutListsArgs) => {
  // State
  const [workoutLists, setWorkoutLists] = useState<WorkoutList[]>([])
  const [editingListId, setEditingListId] = useState<string | null>(null)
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
  const replaceList = (updated: WorkoutList) => {
    setWorkoutLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)))
  }

  const findListByNameInsensitive = (name: string, ignoreId: string | null = null): WorkoutList | null => {
    const lowered = name.trim().toLowerCase()
    return workoutLists.find((l) => l.id !== ignoreId && l.name.toLowerCase() === lowered) || null
  }

  const resolveCreateConflict = (
    trimmed: string,
    serverExisting: ExistingList | null,
    { silentExact = false, ignoreId = null }: { silentExact?: boolean; ignoreId?: string | null } = {},
  ): CreateConflict | null => {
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

  const handleCreateList = async (name: string): Promise<CreateListResult> => {
    if (!authenticated) {
      goLogin()
      return { status: "auth" }
    }
    const trimmed = typeof name === "string" ? name.trim() : ""
    if (!trimmed) return { status: "empty" }
    const clientExisting = findListByNameInsensitive(trimmed)
    if (clientExisting) {
      return resolveCreateConflict(trimmed, null) as CreateConflict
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

  const handleCreateListFromSave = async (name: string): Promise<CreateListFromSaveResult> => {
    if (!authenticated) {
      goLogin()
      return { status: "auth" }
    }
    const trimmed = typeof name === "string" ? name.trim() : ""
    if (!trimmed) return { status: "empty" }
    const clientExisting = findListByNameInsensitive(trimmed)
    if (clientExisting) {
      // Save flow: exact duplicates auto-add silently (no toast, no question).
      return resolveCreateConflict(trimmed, null, { silentExact: true }) as CreateConflict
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
  const handleAddPreset = async (
    preset: Parameters<typeof buildListPayload>[0],
  ): Promise<WorkoutList | null> => {
    if (!authenticated) {
      goLogin()
      return null
    }
    try {
      const { name, exercises: seeded } = buildListPayload(preset, exercises, {
        lang: normalizeLang(language),
      })
      if (!name || seeded.length === 0) return null
      // Toggle: tapping an added program removes the list it created.
      const presetNames = new Set(["en", "zh", "es"].map((locale) => presetName(preset, locale).trim().toLowerCase()))
      const existing = workoutLists.find((l) => presetNames.has(String(l.name).trim().toLowerCase()))
      if (existing) {
        await deleteWorkoutList(existing.id)
        setWorkoutLists((prev) => prev.filter((l) => l.id !== existing.id))
        setEditingListId((prev) => (prev === existing.id ? null : prev))
        setJournalFilterListId((prev) => (prev === existing.id ? "all" : prev))
        return existing
      }
      const list = await createWorkoutListWithExercises(name, seeded)
      setWorkoutLists((prev) => [list, ...prev])
      return list
    } catch (err) {
      console.error("handleAddPreset failed", err)
      showError(err?.message || translate("errors.createList"))
      return null
    }
  }

  const handleRenameList = async (
    id: string,
    newName: string,
    { checkConflict = false, ignoreId = null }: { checkConflict?: boolean; ignoreId?: string | null } = {},
  ): Promise<WorkoutList | CreateConflict | null> => {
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

  const handleRemoveList = async (id: string) => {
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
