// Shared finish-time set predicates (imported by both server/db.ts and
// src/lib). Valid set = has reps (> 0); weight is optional (reps-only =
// bodyweight). Invalid = weight present but reps missing (blocks Finish).
// Empty = neither reps nor weight (auto-deleted on Finish).

/** The subset of a logged set these predicates inspect. */
export interface SetRuleInput {
  reps?: number | string | null
  weight?: number | string | null
  id?: string | null
}

/** Outcome of a finish-time sweep over a session's sets. */
export interface SetClassification {
  invalidIds: string[]
  emptyIds: string[]
  validCount: number
}

export const hasReps = (set: SetRuleInput | null | undefined): boolean => {
  return Number(set?.reps) > 0
}

export const hasWeight = (set: SetRuleInput | null | undefined): boolean => {
  const w = set?.weight
  return w !== null && w !== undefined && w !== "" && Number(w) > 0
}

export const isEmptySet = (set: SetRuleInput | null | undefined): boolean => {
  return !hasReps(set) && !hasWeight(set)
}

export const isInvalidSet = (set: SetRuleInput | null | undefined): boolean => {
  return !hasReps(set) && hasWeight(set)
}

export const classifySets = (
  sets: readonly SetRuleInput[] | null | undefined,
): SetClassification => {
  const list = sets || []
  const invalidIds: string[] = []
  const emptyIds: string[] = []
  let validCount = 0
  for (const s of list) {
    if (hasReps(s)) validCount += 1
    else if (hasWeight(s)) {
      if (s?.id) invalidIds.push(s.id)
    } else if (s?.id) emptyIds.push(s.id)
  }
  return { invalidIds, emptyIds, validCount }
}
