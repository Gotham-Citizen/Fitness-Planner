// Shared string-enum normalizers (imported by both server/db.js and src/lib).
// Single source of truth so client and server never drift on defaults.

export const GENDERS = ['male', 'female', 'other']

/** Meme reactions: 'off' | 'cat' | 'dog' | 'both'. */
export const MEME_MODES = ['off', 'cat', 'dog', 'both']

export function normalizeEnum(value, allowed, fallback = null) {
  const v = String(value ?? '').trim().toLowerCase()
  return allowed.includes(v) ? v : fallback
}

export function normalizeGender(value) {
  if (value === null || value === undefined || value === '') return null
  return normalizeEnum(value, GENDERS, null)
}

export function normalizeDisplayName(value) {
  if (value === null || value === undefined) return null
  const trimmed = String(value).trim().slice(0, 30)
  return trimmed.length >= 2 ? trimmed : null
}

/** Meme mode preference — unknown values fall back to 'off'. */
export function normalizeMemeMode(value) {
  return normalizeEnum(value, MEME_MODES, 'off')
}

/** 'rir' | 'rpe' | 'off' — user preference. Defaults to 'rir'. */
export const EFFORT_SCALES = ['rir', 'rpe', 'off']

/** 'rir' | 'rpe' | 'off' — user preference or per-set scale. Defaults to 'rir'. */
export function normalizeEffortScale(value) {
  return normalizeEnum(value, EFFORT_SCALES, 'rir')
}

/** UI themes — ids must match src/utils/themes.js. Defaults to 'dark'. */
export const THEME_IDS = ['dark', 'light', 'forest', 'violet', 'rose', 'iron']

/** Account theme, stored so the monthly report email can use its palette. */
export function normalizeTheme(value) {
  return normalizeEnum(value, THEME_IDS, 'dark')
}
