// Exercise IDs arrive as padded strings ("0025"), unpadded strings ("25"),
// or numbers (25). One lookup handles every variant so session sets, saved
// lists and the exercise catalog can be joined reliably.

export type ExerciseId = string | number
export type ExerciseKey = string | number

/** The catalog fields the views read; records may carry more than this. */
export type ExerciseMeta = {
  id?: ExerciseId | null
  name?: string
  nameZh?: string | null
  nameEs?: string | null
  image?: string | null
}

export const keyVariants = (id: ExerciseId | null | undefined): ExerciseKey[] => {
  if (id == null) return [String(id)]
  const s = String(id)
  const stripped = s.replace(/^0+(?=\d)/, "")
  const variants = new Set<ExerciseKey>([id, s, stripped])
  const numeric = Number(stripped)
  if (Number.isFinite(numeric)) variants.add(numeric)
  return [...variants]
}

// The element type stays whatever the caller passes (catalog records carry
// names and images); only the id is read, so it is the one field asserted here.
type WithId = { id?: ExerciseId | null }

export const buildExerciseMeta = <T>(exercises: readonly T[] = []): Map<ExerciseKey, T> => {
  const map = new Map<ExerciseKey, T>()
  for (const exercise of exercises || []) {
    for (const key of keyVariants((exercise as WithId | null)?.id)) {
      if (!map.has(key)) map.set(key, exercise)
    }
  }
  return map
}

export const lookupExercise = <T>(
  map: Map<ExerciseKey, T>,
  id: ExerciseId | null | undefined,
): T | undefined => {
  for (const key of keyVariants(id)) {
    if (map.has(key)) return map.get(key)
  }
  return undefined
}
