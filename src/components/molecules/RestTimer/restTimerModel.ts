export const PRESETS = [30, 60, 90, 120, 180, 300]
export const DEFAULT_SECS = 60

export const loadEnabled = (exerciseId: string | number): boolean => {
  try {
    const v = localStorage.getItem(`rest-enabled-${exerciseId}`)
    return v === null ? true : v === "1"
  } catch {
    return true
  }
}

export const loadSecs = (exerciseId: string | number): number => {
  try {
    const v = parseInt(localStorage.getItem(`rest-secs-${exerciseId}`) ?? "", 10)
    return Number.isFinite(v) && v >= 5 && v <= 1800 ? v : DEFAULT_SECS
  } catch {
    return DEFAULT_SECS
  }
}

export const formatClock = (totalSecs: number): string => {
  const s = Math.max(0, Math.round(totalSecs))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, "0")}`
}

// A controlled rest duration is clamped to the server's 5s–30min bounds.
export const normalizeSecs = (value: number | string | null | undefined): number => {
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(1800, Math.max(5, Math.round(n))) : DEFAULT_SECS
}
