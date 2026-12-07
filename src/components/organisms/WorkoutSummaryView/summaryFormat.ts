// Utils
import { formatDateTime } from "../../../utils/format"

export const formatDate = (iso?: string | null, locale?: string): string => {
  if (!iso) return ""
  return formatDateTime(iso, locale)
}

export const formatNum = (n: number, locale?: string): string => {
  return Number.isFinite(n) ? n.toLocaleString(locale) : "—"
}

export const formatWeight = (kg: number, inLbs: boolean): number | string => {
  if (!Number.isFinite(kg)) return "—"
  return inLbs ? Math.round(kg * 2.20462 * 10) / 10 : Math.round(kg * 10) / 10
}

export const tierClass = (tier?: string | null): string => {
  return `rank-badge is-${String(tier || "unranked").toLowerCase().replace(/[^a-z]+/g, "")}`
}
