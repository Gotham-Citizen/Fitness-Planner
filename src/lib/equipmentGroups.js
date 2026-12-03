// Canonical equipment grouping for the library's Equipment tab.
// The mapping lives in shared/equipment.js so the API pagination filter and
// the client group exactly the same raw values.

import { canonicalEquipment, CUSTOM_EQUIPMENT_KEY } from "../../shared/equipment.js"

export { canonicalEquipment, CUSTOM_EQUIPMENT_KEY }

// A user-created exercise is one whose owning user is set. The API returns
// the column as `user_id` (snake_case) on some payloads and `userId` on
// others; `isCustom` is accepted as a hint for callers that add it.
export const isCustomExercise = (ex) =>
  ex != null && (ex.user_id != null || ex.userId != null || ex.isCustom === true)

/**
 * Groups exercises by canonical equipment key. Custom (user-created)
 * exercises go to a dedicated "custom" group, independent of their
 * equipment field. Returns [{ key, exercises }], unsorted.
 */
export const groupExercisesByEquipment = (exercises) => {
  const map = new Map()
  for (const ex of exercises || []) {
    const key = isCustomExercise(ex) ? CUSTOM_EQUIPMENT_KEY : canonicalEquipment(ex?.equipment)
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(ex)
  }
  return [...map.entries()].map(([key, exercises]) => ({ key, exercises }))
}
