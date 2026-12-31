// React
import { useCallback, useEffect, useMemo, useState } from "react"

import type { OpenPlannerExercises, ShowError, Translate } from "./types"

// Utils
import { appendViewedTarget, buildHierarchy, fetchExercise, fetchExercises, findExercise, forgetMorphSource, isCustomExercise, loadViewedTargets, runMorphUpdate, runReturnMorph, searchExercises, titleCase, type ViewedTarget } from "../lib/index";
import { normalizeLang } from "../utils/index"

import type { Exercise } from "../types/index"

/** What the library has drilled into: a category, a muscle target, or an equipment. */
export type CatalogSelection = {
  category?: string
  target?: string | null
  equipment?: string
}

/** Everything the catalog reads from the app shell. */
export type ExerciseCatalogArgs = {
  authenticated: boolean
  language: string
  showError: ShowError
  translate: Translate
  openPlannerExercises: OpenPlannerExercises
}

const mergeExercises = (publicRows: Exercise[], customRows: Exercise[]): Exercise[] => {
  const byId = new Map<Exercise["id"], Exercise>()
  for (const ex of publicRows) byId.set(ex.id, ex)
  for (const ex of customRows) byId.set(ex.id, ex)
  return [...byId.values()].sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
}

/**
 * The public exercise catalog plus the library's selection, search and
 * recently-viewed state. The public rows load once (cacheable); only the
 * user's custom exercises are fetched after login and hidden on logout.
 */
export const useExerciseCatalog = ({
  authenticated,
  language,
  showError,
  translate,
  openPlannerExercises,
}: ExerciseCatalogArgs) => {
  // State
  const [catalogState, setCatalogState] = useState<Exercise[] | null>(null)
  const [selected, setSelected] = useState<CatalogSelection | null>(null)
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [sortAlpha, setSortAlpha] = useState(false)
  const [sortByDifficulty, setSortByDifficulty] = useState(false)
  const [viewedTargets, setViewedTargets] = useState<ViewedTarget[]>(loadViewedTargets)

  useEffect(() => {
    let alive = true
    fetchExercises({ publicOnly: true })
      .then((publicRows) => {
        if (!alive) return
        setCatalogState((prev) => mergeExercises(publicRows, prev?.filter(isCustomExercise) ?? []))
      })
      .catch((err) => {
        if (!alive) return
        console.error("Failed to load exercise data", err)
        showError(translate("errors.loadExercises"))
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!authenticated) return undefined
    let alive = true
    fetchExercises({ customOnly: true })
      .then((customRows) => {
        if (!alive) return
        setCatalogState((prev) => mergeExercises(
          prev?.filter((ex) => !isCustomExercise(ex)) ?? [],
          [...(prev?.filter(isCustomExercise) ?? []), ...customRows],
        ))
      })
      .catch((err) => {
        if (!alive) return
        console.error("Failed to load custom exercises", err)
        showError(translate("errors.loadExercises"))
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated])

  // Hooks
  // Custom rows are derived out when signed out, so logout never triggers a
  // synchronous state update or a refetch of the public catalog.
  const exercises = useMemo(
    () => (authenticated ? catalogState : catalogState?.filter((ex) => !isCustomExercise(ex)) ?? null),
    [authenticated, catalogState],
  )

  // Values
  const hierarchy = useMemo(
    () => (exercises ? buildHierarchy(exercises, null, normalizeLang(language)) : []),
    [exercises, language],
  )

  const equipments = useMemo(() => {
    const set = new Set<string>()
    for (const ex of exercises || []) {
      if (typeof ex?.equipment === "string" && ex.equipment.trim()) set.add(ex.equipment.trim())
    }
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [exercises])

  const searching = searchQuery.trim() !== ""
  const searchLang = normalizeLang(language)
  const searchResults = useMemo(
    () => (exercises && searching ? searchExercises(exercises, searchQuery, searchLang) : []),
    [exercises, searching, searchQuery, searchLang],
  )

  const selectedTarget = useMemo(() => {
    if (!selected || !exercises) return null
    if (!selected.target) return null
    const part = hierarchy.find((p) => p.name === selected.category)
    const target = part?.targets.find((t) => t.name === selected.target)
    if (!part || !target) return null
    return { categoryLabel: titleCase(part.name), ...target }
  }, [selected, hierarchy, exercises])

  const selectedCategory = useMemo(() => {
    if (!selected || !exercises) return null
    const part = hierarchy.find((p) => p.name === selected.category)
    if (!part) return null
    return part
  }, [selected, hierarchy, exercises])

  // Actions
  // Library rows omit instruction bodies; fetch them only when a movement opens.
  const withExerciseDetails = useCallback(async (ex: Exercise): Promise<Exercise> => {
    if (!ex || (ex.instructions && ex.instruction_steps)) return ex
    try {
      const full = await fetchExercise(ex.id)
      return { ...ex, ...full }
    } catch (err) {
      console.error("Failed to load exercise detail", err)
      showError(translate("errors.loadExercises"))
      return ex
    }
  }, [showError, translate])

  const logViewedTarget = (category: string, target: string) => {
    setViewedTargets((prev) => appendViewedTarget(prev, category, target))
  }

  const handleSelectTarget = (category: string, target: string) => {
    openPlannerExercises()
    setSelectedExercise(null)
    setSelected({ category, target })
    logViewedTarget(category, target)
    setSortAlpha(false)
    setSortByDifficulty(false)
  }

  const handleSelectCategory = (category?: string | null) => {
    openPlannerExercises()
    setSelectedExercise(null)
    if (!category) {
      setSelected(null)
      setSortAlpha(false)
      setSortByDifficulty(false)
      return
    }
    setSelected({ category, target: null })
    setSortAlpha(false)
    setSortByDifficulty(false)
  }

  // M6 — equipment scope selection from the library's Equipment tab.
  const handleSelectEquipment = (equipment?: string | null) => {
    openPlannerExercises()
    setSelectedExercise(null)
    setSelected(equipment ? { equipment } : null)
    setSortAlpha(false)
    setSortByDifficulty(false)
  }

  const handleSelectMuscle = (category: string, target: string) => {
    setSearchQuery("")
    handleSelectTarget(category, target)
  }

  const handleSelectExercise = async (ex: Exercise | null | undefined) => {
    if (!ex) return
    // Every state change belongs inside the morph update. Flushing the tab
    // switch before startViewTransition would re-render (and re-mount) the
    // card list before the old snapshot is taken, so the tapped card — and
    // the names it carries — would be gone and the first tap would just cut
    // to the detail page. The fetch below stays outside the transition so it
    // never delays the snapshot.
    runMorphUpdate(() => {
      openPlannerExercises()
      setSelectedExercise(ex)
    })
    if (ex.category && ex.target) logViewedTarget(ex.category, ex.target)
    const full = await withExerciseDetails(ex)
    if (full !== ex) setSelectedExercise((prev) => (prev && prev.id === ex.id ? full : prev))
  }

  // Back is the same morph, reversed: the detail shrinks into the card it grew
  // out of. PagePush reads the pending mark and swaps layers without sliding.
  const handleCloseDetail = () => runReturnMorph(() => setSelectedExercise(null))

  const handleOpenFromWorkout = async (snapshot: Exercise) => {
    // Opened from a session, not from a card: there is no card to shrink into.
    forgetMorphSource()
    const base = findExercise(exercises || [], snapshot.id) || snapshot
    setSelectedExercise(base)
    const full = await withExerciseDetails(base)
    if (full !== base) setSelectedExercise((prev) => (prev && prev.id === base.id ? full : prev))
  }

  return {
    exercises,
    setExercises: setCatalogState,
    selected,
    setSelected,
    selectedExercise,
    setSelectedExercise,
    searchQuery,
    setSearchQuery,
    searching,
    searchResults,
    sortAlpha,
    sortByDifficulty,
    setSortAlpha,
    setSortByDifficulty,
    hierarchy,
    equipments,
    viewedTargets,
    selectedTarget,
    selectedCategory,
    withExerciseDetails,
    handleSelectTarget,
    handleSelectCategory,
    handleSelectEquipment,
    handleSelectMuscle,
    handleSelectExercise,
    handleCloseDetail,
    handleOpenFromWorkout,
  }
}
