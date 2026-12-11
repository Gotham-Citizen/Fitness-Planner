// Shared "trailing N days" window helpers. `days = 0` means all time.

export const DAY_MS = 86400000

export const resolveNowMs = (now: number | string | Date = Date.now()): number => {
  return typeof now === "number" ? now : new Date(now).getTime()
}

export const trailingCutoffMs = (nowMs: number, days: number): number => {
  return nowMs - days * DAY_MS
}

/** Strict `t > cutoff` match, same as the previous per-file filters. */
export const inTrailingWindow = (tMs: number, days: number, nowMs: number): boolean => {
  if (!days) return true
  return tMs > trailingCutoffMs(nowMs, days)
}

export const filterTrailing = <T>(
  items: T[] | null | undefined,
  getMs: (item: T) => number,
  days: number,
  now?: number | string | Date,
): T[] => {
  if (!days) return items || []
  const nowMs = resolveNowMs(now)
  const cutoff = trailingCutoffMs(nowMs, days)
  return (items || []).filter((item) => {
    const t = getMs(item)
    return Number.isFinite(t) && t > cutoff
  })
}
