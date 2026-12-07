export const WEEKDAY_SEED_SUNDAY = new Date(2024, 0, 7, 12, 0, 0)

// Counters land on one decimal; values arrive from the journal already rounded.
export const round1 = (v: number): number => Math.round(v * 10) / 10

export const formatTime = (iso?: string | null, locale = "en"): string => {
  if (!iso) return ""
  return new Date(iso).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })
}

export const formatLong = (key?: string | null, locale = "en"): string => {
  if (!key) return ""
  return new Date(`${key}T12:00:00`).toLocaleDateString(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  })
}
