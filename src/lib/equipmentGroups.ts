// Canonical equipment grouping for the library's Equipment tab.
// The mapping lives in shared/equipment.js so the API pagination filter and
// the client group exactly the same raw values.

import { canonicalEquipment, CUSTOM_EQUIPMENT_KEY } from "../../shared/equipment"

export { canonicalEquipment, CUSTOM_EQUIPMENT_KEY }

const CUSTOM_EQUIPMENT_KEY_STRING = String(CUSTOM_EQUIPMENT_KEY)

/** The ownership fields that mark a user-created exercise. */
type OwnershipFields = {
  user_id?: unknown
  userId?: unknown
  isCustom?: boolean
  equipment?: string | null
  id?: unknown
}

// A user-created exercise is one whose owning user is set. The API returns
// the column as `user_id` (snake_case) on some payloads and `userId` on
// others; `isCustom` is accepted as a hint for callers that add it.
export const isCustomExercise = (ex: OwnershipFields | null | undefined): boolean =>
  ex != null && (ex.user_id != null || ex.userId != null || ex.isCustom === true)

/**
 * Groups exercises by canonical equipment key. Custom (user-created)
 * exercises go to a dedicated "custom" group, independent of their
 * equipment field. Returns [{ key, exercises }], unsorted.
 */
export const groupExercisesByEquipment = <T extends OwnershipFields>(
  exercises: readonly T[] | null | undefined,
): { key: string; exercises: T[] }[] => {
  const map = new Map<string, T[]>()
  for (const ex of exercises || []) {
    // canonicalEquipment is shared JS; an unknown gear keeps its null key, as before.
    const key = isCustomExercise(ex) ? CUSTOM_EQUIPMENT_KEY_STRING : (canonicalEquipment(ex?.equipment) as string)
    const group = map.get(key)
    if (group) group.push(ex)
    else map.set(key, [ex])
  }
  return [...map.entries()].map(([key, list]) => ({ key, exercises: list }))
}
