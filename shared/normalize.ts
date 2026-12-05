// Shared string-enum normalizers (imported by both server/db.ts and src/lib).
// Single source of truth so client and server never drift on defaults.
//
// Each exported array is `as const`; its union type lives right next to it so
// the runtime allowlist and the compile-time type can never disagree.

export const GENDERS = ["male", "female", "other"] as const

/** Gender stored on an account. */
export type Gender = (typeof GENDERS)[number]

/** Meme reactions: 'off' | 'cat' | 'dog' | 'both'. */
export const MEME_MODES = ["off", "cat", "dog", "both"] as const

/** Which meme reactions an account wants to see. */
export type MemeMode = (typeof MEME_MODES)[number]

/**
 * Lower-cases and trims `value`, returning it only when it is one of `allowed`.
 * Unknown input yields `fallback`, so callers always get a known member.
 */
export const normalizeEnum = <T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T | null = null,
): T | null => {
  const v = String(value ?? "").trim().toLowerCase()
  return (allowed as readonly string[]).includes(v) ? (v as T) : fallback
}

export const normalizeGender = (value: unknown): Gender | null => {
  if (value === null || value === undefined || value === "") return null
  return normalizeEnum(value, GENDERS, null)
}

export const normalizeDisplayName = (value: unknown): string | null => {
  if (value === null || value === undefined) return null
  const trimmed = String(value).trim().slice(0, 30)
  return trimmed.length >= 2 ? trimmed : null
}

/** 'rir' | 'rpe' | 'off' — user preference. Defaults to 'rir'. */
export const EFFORT_SCALES = ["rir", "rpe", "off"] as const

/** Which effort scale the session UI shows. */
export type EffortScale = (typeof EFFORT_SCALES)[number]

/** 'rir' | 'rpe' | 'off' — user preference or per-set scale. Defaults to 'rir'. */
export const normalizeEffortScale = (value: unknown): EffortScale =>
  normalizeEnum(value, EFFORT_SCALES, "rir") ?? "rir"

/** Meme mode preference — unknown values fall back to 'off'. */
export const normalizeMemeMode = (value: unknown): MemeMode =>
  normalizeEnum(value, MEME_MODES, "off") ?? "off"

/** UI themes — ids must match src/utils/themes.ts. Defaults to 'dark'. */
export const THEME_IDS = ["dark", "light", "forest", "violet", "rose", "iron"] as const

/** Account theme, stored so the monthly report email can use its palette. */
export type ThemeId = (typeof THEME_IDS)[number]

export const normalizeTheme = (value: unknown): ThemeId =>
  normalizeEnum(value, THEME_IDS, "dark") ?? "dark"
