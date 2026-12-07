// Numeric model and copy for the recovery, fatigue and strength views: the
// decay constants, the absolute shade bands and the human labels. The views
// read the bands directly, so levels never renormalize to the hardest muscle
// on screen.

export const RECOVERY_HOURS = 72

// --- openGym-style fatigue / retained-strength (modes 2 + 3 of the muscle map) ---
export const FATIGUE_HALF_LIFE_MS = 36 * 3600 * 1000
export const FATIGUE_REF_VOLUME = 2000
export const FATIGUE_MIN_SESSIONS = 3
export const FATIGUE_SCAN_MS = 30 * 24 * 3600 * 1000
export const STRENGTH_FULL_MS = 14 * 24 * 3600 * 1000
export const STRENGTH_HALF_LIFE_MS = 28 * 24 * 3600 * 1000
export const STRENGTH_FLOOR = 0.5
export const BODYWEIGHT_REF_KG = 75

export const FATIGUE_STATES = Object.freeze({ READY: "ready", RECOVERING: "recovering", FATIGUED: "fatigued" })
export const halfLifeDecay = (ageMs: number, halfLifeMs: number): number => 0.5 ** (ageMs / halfLifeMs)

// Absolute shade bands for the Fatigue view (same numbers as openGym's Stats:
// levels must not renormalize to the hardest muscle on screen).
export const FATIGUE_LEVELS = Object.freeze([
  { at: 0, level: 0 },
  { at: 0.15, level: 1 },
  { at: 0.25, level: 2 },
  { at: 0.4, level: 3 },
  { at: 0.55, level: 4, exclusive: true },
])

// Absolute shade bands for the Strength view (raw retained strength 0.5-1.0:
// floor/untrained sits at L0, full strength within 14d at L4).
export const STRENGTH_LEVELS = Object.freeze([
  { at: 0, level: 0 },
  { at: 0.625, level: 1 },
  { at: 0.75, level: 2 },
  { at: 0.875, level: 3 },
  { at: 0.97, level: 4, exclusive: true },
])

/** Consumer-facing fatigue state for one numeric fatigue value (openGym boundaries). */
export const fatigueStateOf = (value: number): string => {
  if (value < 0.25) return FATIGUE_STATES.READY
  if (value <= 0.5) return FATIGUE_STATES.RECOVERING
  return FATIGUE_STATES.FATIGUED
}

export const fatigueStateFor = (value: number): string => {
  if (value > 0.5) return "fatigued"
  if (value >= 0.25) return "recovering"
  return "ready"
}

export const formatLastTrained = (iso: string | null | undefined, lang?: string): string => {
  const zh = String(lang || "").toLowerCase().startsWith("zh")
  if (!iso) return zh ? "从未训练" : "not trained yet"
  const ms = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(ms) || ms < 0) return zh ? "刚刚" : "just now"
  const mins = Math.floor(ms / 60000)
  if (mins < 1) return zh ? "刚刚" : "just now"
  if (mins < 60) return zh ? `${mins}分钟前` : `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 48) return zh ? `${hours}小时前` : `${hours}h ago`
  const days = Math.floor(hours / 24)
  return zh ? `${days}天前` : `${days}d ago`
}
