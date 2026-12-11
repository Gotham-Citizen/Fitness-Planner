// Bodyweight helpers: profile canonical value + per-session stamp fallback.
// Session shape: { bodyweight, bodyweightUnit, startedAt, completedAt }
// User shape:    { bodyweight, bodyweightUnit, gender }

import { fromKg, toKg } from "./units"

// Types
import type { SessionLike } from "../types/workout"

/** The profile fields the canonical bodyweight reads. */
type BodyweightProfile = { bodyweight?: number | string | null; bodyweightUnit?: string | null }

export { fromKg, toKg }
export const BODYWEIGHT_FALLBACK_KG = 75

/** Canonical profile bodyweight in kg (null when never logged). */
export const profileBodyweightKg = (user: BodyweightProfile | null | undefined): number | null => {
  if (!user) return null
  return toKg(user.bodyweight, user.bodyweightUnit || "kg")
}

/** Best bodyweight for one session: stamped value, else profile, else null. */
export const sessionBodyweightKg = (
  session: SessionLike | null | undefined,
  profileKg: number | null | undefined,
): number | null => {
  const stamped = toKg(session?.bodyweight, session?.bodyweightUnit || "kg")
  if (stamped) return stamped
  if (profileKg != null && profileKg > 0) return profileKg
  return null
}

export const isValidBodyweight = (value: unknown): boolean => {
  const n = Number(value)
  return Number.isFinite(n) && n > 20 && n < 400
}

/** Re-express a form value in another unit; invalid/empty input is left alone. */
export const convertWeightValue = (
  value: string,
  fromUnit?: string | null,
  toUnit?: string | null,
): string => {
  if (fromUnit === toUnit) return value
  const kg = toKg(value, fromUnit)
  if (kg == null) return value
  const converted = fromKg(kg, toUnit)
  return converted == null ? value : String(converted)
}
