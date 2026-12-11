// Utils
import type { BalanceMode } from "./balanceModel"

/**
 * Per-muscle display strings for the active mode: readiness/strength
 * percentages, level badges and the row's detail line.
 */
import type { MuscleLevels, MuscleLoad } from "../../../lib/muscleMap"
import { fatigueStateFor, fatigueStateOf } from "../../../lib/recovery"

/** What the formatters read from the page. */
export type BalanceFormattersArgs = {
  mode: BalanceMode
  levels: MuscleLevels
  volume: MuscleLoad
  fatigue: MuscleLoad
  strength: MuscleLoad
  /** Muscles with any strength history; the rest show "not trained". */
  strengthTrained: Record<string, boolean | undefined>
  t: (key: string, options?: Record<string, unknown>) => string
}

export const createBalanceFormatters = ({
  mode,
  levels,
  volume,
  fatigue,
  strength,
  strengthTrained,
  t,
}: BalanceFormattersArgs) => {
  const readinessPercentFor = (slug: string): number => {
    const v = Number(fatigue[slug] || 0)
    return Math.max(0, Math.min(100, Math.round((1 - v) * 100)))
  }

  const strengthPercentFor = (slug: string): number => {
    const v = Number(strength[slug] || 0)
    return Math.max(0, Math.min(100, Math.round(v * 100)))
  }

  const fatiguePercentFor = (slug: string): number => {
    const v = Number(fatigue[slug] || 0)
    return Math.max(0, Math.min(100, Math.round(v * 100)))
  }

  const barPercentFor = (slug: string): number => {
    if (mode === "ready") return readinessPercentFor(slug)
    if (mode === "strength") return strengthTrained[slug] ? strengthPercentFor(slug) : 0
    return (levels[slug] || 0) * 25
  }

  const strengthBandFor = (slug: string): string => {
    if (!strengthTrained[slug]) return t("balance.notTrained")
    const p = strengthPercentFor(slug)
    if (p >= 90) return t("balance.strong")
    if (p >= 75) return t("balance.developing")
    return t("balance.weak")
  }

  const badgeFor = (slug: string): string => {
    if (mode === "ready") return `${readinessPercentFor(slug)}%`
    if (mode === "strength") {
      if (!strengthTrained[slug]) return "—"
      return `L${levels[slug]} (${strengthPercentFor(slug)}%)`
    }
    if (mode === "fatigue" || mode === "recovery") {
      if (!(fatigue[slug] > 0)) return "—"
      return `L${levels[slug]} (${fatiguePercentFor(slug)}%)`
    }
    return levels[slug] > 0 ? `L${levels[slug]}` : "—"
  }

  const stateLabel = (state: string): string => state === "ready" ? t("balance.ready") : state === "recovering" ? t("balance.recovering") : t("balance.fatigued")

  const detailFor = (slug: string): string => {
    if (mode === "strength") {
      if (!strengthTrained[slug]) return t("balance.notTrained")
      return `${strengthPercentFor(slug)}% ${strengthBandFor(slug)}`
    }
    if (mode === "fatigue") {
      const v = fatigue[slug] || 0
      return `${fatiguePercentFor(slug)}% ${stateLabel(fatigueStateOf(v))}`
    }
    if (mode === "ready") {
      return `${readinessPercentFor(slug)}% ${t("balance.ready")}`
    }
    if (mode === "recovery") {
      return `${fatiguePercentFor(slug)}% ${stateLabel(fatigueStateFor(fatigue[slug] || 0))}`
    }
    const v = volume[slug] || 0
    return t("balance.effectiveSets", { v: (Math.round(v * 10) / 10).toFixed(1) })
  }

  return { barPercentFor, badgeFor, detailFor }
}

/** The per-muscle display helpers the rows and badges read. */
export type BalanceFormatters = ReturnType<typeof createBalanceFormatters>
