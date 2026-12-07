import type { PartCard } from "./libraryTypes"

import type { HierarchyCategory } from "../../../lib/muscles"
import { alphaCompare, localizedCategory } from "../../../lib/muscles"
import type { RecentRow } from "../../../lib/recent"

import type { Exercise } from "../../../types/exercise"

/** Library order: difficulty first when sorting by difficulty, else by name. */
export const sortLibraryExercises = (
  exercises: Exercise[],
  { sortByAlpha, sortByDifficulty, lang }: { sortByAlpha: boolean; sortByDifficulty: boolean; lang: string },
): Exercise[] => {
  if (!sortByDifficulty && !sortByAlpha) return exercises
  const sorted = [...exercises]
  if (sortByDifficulty) {
    sorted.sort((a: Exercise, b: Exercise) => {
      const diffA = a.difficulty ?? 1
      const diffB = b.difficulty ?? 1
      if (diffA !== diffB) return diffA - diffB
      return alphaCompare(a, b, lang)
    })
  } else {
    sorted.sort((a: Exercise, b: Exercise) => alphaCompare(a, b, lang))
  }
  return sorted
}

// Part cards follow the anatomy order from buildHierarchy (neck, shoulders,
// chest, back, arms, waist, legs, cardio) rather than exercise count.
export const buildPartCards = (hierarchy?: HierarchyCategory[] | null): PartCard[] => (hierarchy || []).map((part) => ({
  name: part.name,
  label: localizedCategory(part.name),
  count: part.count,
  image: part.targets?.[0]?.exercises?.[0]?.image || null,
}))

/** Most recent training date per body part, from the recent rows. */
export const lastTrainedByPart = (recentTouched?: RecentRow[] | null): Map<string, string> => {
  const byPart = new Map<string, string>()
  for (const row of recentTouched || []) {
    if (!row?.lastTrainedAt) continue
    const prev = byPart.get(row.category)
    if (!prev || row.lastTrainedAt > prev) byPart.set(row.category, row.lastTrainedAt)
  }
  return byPart
}
