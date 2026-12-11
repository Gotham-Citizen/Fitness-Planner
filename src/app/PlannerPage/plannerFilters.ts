// Utils
import type { PlannerTargetFilter } from "./plannerTypes"

import { canonicalEquipment, CUSTOM_EQUIPMENT_KEY, isCustomExercise } from "../../lib/equipmentGroups"
import { alphaCompare, localizedTarget, searchExercises } from "../../lib/muscles"

// Types
import type { Exercise } from "../../types/exercise"

// Sub-muscle chip filter persists across movement-detail round-trips
// (the planner unmounts, which would otherwise reset it). Stored as
// { scope, target } so a stale value for another scope derives to null.
const TARGET_FILTER_KEY = "planner-target-filter"

type ScopedPoolNames = {
  targetName?: string | null
  categoryName?: string | null
  equipment?: string | null
}

export const loadTargetFilter = (): PlannerTargetFilter => {
  try {
    const raw = sessionStorage.getItem(TARGET_FILTER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed.scope !== "string" || typeof parsed.target !== "string") return null
    return { scope: parsed.scope, target: parsed.target }
  } catch {
    return null
  }
}

export const saveTargetFilter = (value: PlannerTargetFilter) => {
  try {
    sessionStorage.setItem(TARGET_FILTER_KEY, JSON.stringify(value))
  } catch {
    // ignore (storage unavailable)
  }
}

// Current scope's exercise pool (target > category > equipment > all).
export const scopedPoolFor = (
  exercises: Exercise[] | null,
  { targetName, categoryName, equipment }: ScopedPoolNames,
): Exercise[] => {
  if (!exercises) return []
  if (targetName) return exercises.filter((ex) => ex.target === targetName)
  if (categoryName) return exercises.filter((ex) => ex.category === categoryName)
  if (equipment === CUSTOM_EQUIPMENT_KEY) return exercises.filter(isCustomExercise)
  if (equipment) return exercises.filter((ex) => canonicalEquipment(ex.equipment) === equipment)
  return exercises
}

// Distinct difficulty levels present in the current scope, sorted ascending.
export const difficultiesFor = (pool: Exercise[] | null): number[] => {
  if (!pool) return []
  const set = new Set<number>()
  for (const ex of pool) set.add(ex.difficulty ?? 1)
  return Array.from(set).sort((a, b) => a - b)
}

// Sub-muscle + difficulty filters on top of the scoped pool.
export const filterPool = (
  scopedPool: Exercise[],
  targetFilter: string | null,
  difficultyFilter: number | null,
): Exercise[] => {
  let pool = targetFilter
    ? scopedPool.filter((ex) => ex.target === targetFilter)
    : scopedPool
  if (difficultyFilter != null) {
    pool = pool.filter((ex) => (ex.difficulty ?? 1) === difficultyFilter)
  }
  return pool
}

// Alphabetical or difficulty sort helper.
export const sortPool = (
  filteredPool: Exercise[] | null,
  sortAlpha: boolean,
  sortByDifficulty: boolean,
  lang: string,
): Exercise[] => {
  if (!filteredPool) return []
  if (!sortAlpha && !sortByDifficulty) return filteredPool
  const sorted = [...filteredPool]
  if (sortByDifficulty) {
    sorted.sort((a, b) => {
      const diffA = a.difficulty ?? 1
      const diffB = b.difficulty ?? 1
      if (diffA !== diffB) return diffA - diffB
      return alphaCompare(a, b, lang)
    })
  } else {
    sorted.sort((a, b) => alphaCompare(a, b, lang))
  }
  return sorted
}

// Sub-muscle chips: distinct targets in the current scope, A to Z by label.
export const targetsFor = (
  scopedPool: Exercise[] | null,
  lang: string,
): { name: string; label: string }[] => {
  const seen = new Set<string>()
  const names: string[] = []
  for (const ex of scopedPool || []) {
    if (!ex.target || seen.has(ex.target)) continue
    seen.add(ex.target)
    names.push(ex.target)
  }
  return names
    .map((name) => ({ name, label: localizedTarget(name) }))
    .sort((a, b) => a.label.localeCompare(b.label, lang))
}

// Search inside the current scope.
export const searchScoped = (
  scopedPool: Exercise[],
  searchQuery: string,
  lang: string,
  sortAlpha: boolean,
  sortByDifficulty: boolean,
  difficultyFilter: number | null,
): Exercise[] => {
  const q = searchQuery?.trim()
  if (!q) return []
  let results: Exercise[] = searchExercises(scopedPool, q, lang)

  if (difficultyFilter != null) {
    results = results.filter((ex) => (ex.difficulty ?? 1) === difficultyFilter)
  }

  if (sortAlpha && !sortByDifficulty) {
    results = results.slice().sort((a, b) => alphaCompare(a, b, lang))
  } else if (sortByDifficulty) {
    results = results.slice().sort((a, b) => {
      const diffA = a.difficulty ?? 1
      const diffB = b.difficulty ?? 1
      if (diffA !== diffB) return diffA - diffB
      return alphaCompare(a, b, lang)
    })
  }
  return results
}
