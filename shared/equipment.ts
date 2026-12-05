// Canonical equipment grouping shared by the API (pagination filters) and the
// client (library grouping). Pure data + helpers — no i18n, no React.

// Dedicated group key for user-created exercises. Not part of the canonical
// equipment taxonomy; used only by the Equipment picker and the scoped pool.
export const CUSTOM_EQUIPMENT_KEY = "custom"

// Exact merge map: raw equipment values → group key.
// - "olympic barbell" → "barbell" (same lift, one card)
// - "assisted" → "body weight" (assistance adds no equipment)
// - specialized leftovers → "other" (pinned last in the UI)
export const EQUIPMENT_MERGE_MAP: Readonly<Record<string, string>> = {
  "olympic barbell": "barbell",
  assisted: "body weight",
  hammer: "other",
  "skierg machine": "other",
  tire: "other",
  "upper body ergometer": "other",
}

// Canonical keys that keep their own card (post-merge).
export const EQUIPMENT_GROUP_KEYS = [
  "band",
  "barbell",
  "body weight",
  "bosu ball",
  "cable",
  "dumbbell",
  "elliptical machine",
  "ez barbell",
  "kettlebell",
  "leverage machine",
  "medicine ball",
  "resistance band",
  "roller",
  "rope",
  "sled machine",
  "smith machine",
  "stability ball",
  "stationary bike",
  "stepmill machine",
  "trap bar",
  "weighted",
  "wheel roller",
] as const

const GROUP_KEY_SET: ReadonlySet<string> = new Set(EQUIPMENT_GROUP_KEYS)

// Every raw equipment string that maps to a known group.
const KNOWN_RAW_VALUES: string[] = [
  ...new Set([...Object.keys(EQUIPMENT_MERGE_MAP), ...EQUIPMENT_GROUP_KEYS]),
].sort()

// Values that belong somewhere other than "other". Everything else —
// unknown strings plus the merge-map entries that point at "other" — lands
// in the "other" bucket.
const KNOWN_NON_OTHER_VALUES: string[] = KNOWN_RAW_VALUES.filter((value) => {
  const key = String(value || "").trim().toLowerCase()
  if (EQUIPMENT_MERGE_MAP[key]) return EQUIPMENT_MERGE_MAP[key] !== "other"
  return key !== "other"
})

/**
 * Returns the canonical group key for a raw equipment string.
 * Merged values follow EQUIPMENT_MERGE_MAP; known keys pass through
 * unchanged; unknown/custom values land in the "other" bucket.
 */
export const canonicalEquipment = (raw: unknown): string => {
  const key = String(raw || "").trim().toLowerCase()
  if (!key) return "body weight"
  if (EQUIPMENT_MERGE_MAP[key]) return EQUIPMENT_MERGE_MAP[key]
  return GROUP_KEY_SET.has(key) ? key : "other"
}

/**
 * Raw equipment values that belong to a canonical group. Returns null for
 * "other", which is the complement of the known values (use
 * knownNonOtherEquipmentRawValues() with NOT IN).
 */
export const equipmentGroupRawValues = (groupKey: unknown): string[] | null => {
  const key = String(groupKey || "").trim().toLowerCase()
  if (key === "other") return null
  if (!GROUP_KEY_SET.has(key)) return []
  const raws = [key]
  for (const [raw, canonical] of Object.entries(EQUIPMENT_MERGE_MAP)) {
    if (canonical === key) raws.push(raw)
  }
  return raws
}

export const knownNonOtherEquipmentRawValues = (): string[] => KNOWN_NON_OTHER_VALUES
