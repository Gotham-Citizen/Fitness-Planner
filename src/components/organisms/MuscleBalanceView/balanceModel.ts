// Utils
import type { MuscleLevels, MuscleLoad } from "../../../lib/muscleMap"
import { levelsOf, musclesForSide, rankOf } from "../../../lib/muscleMap"
import { FATIGUE_LEVELS, STRENGTH_LEVELS } from "../../../lib/recovery"

/** Which balance ranking the page shows. */
export type BalanceMode = "volume" | "ready" | "recovery" | "fatigue" | "strength"

/** Level buckets plus the worked/missed split for the active mode. */
export type BalanceRanking = {
  levels: MuscleLevels
  ranked: { worked: string[]; missed: string[] }
}

export const MODES: Array<{ id: BalanceMode; key: string }> = [
  { id: "volume", key: "balance.volume" },
  { id: "ready", key: "balance.ready" },
  { id: "recovery", key: "balance.recovering" },
  { id: "fatigue", key: "balance.fatigue" },
  { id: "strength", key: "balance.strength" },
]

export const WINDOWS = [
  { id: 0, key: "balance.allTime" },
  { id: 7, key: "balance.thisWeek" },
  { id: 30, key: "balance.last30d" },
]

export const slugsForSide = (
  orderedSlugs: string[],
  stateSet: Set<string> | null | undefined,
  s: string,
): string[] => {
  const visible = new Set(musclesForSide(s))
  return orderedSlugs.filter((slug) => visible.has(slug) && (!stateSet || stateSet.has(slug)))
}

/** Level buckets and worked/missed ordering for the active mode. */
export const balanceRanking = (
  mode: BalanceMode,
  { volume, fatigue, strength, muscles }: {
    volume: MuscleLoad
    fatigue: MuscleLoad
    strength: MuscleLoad
    muscles: string[]
  },
): BalanceRanking => {
  if (mode === "fatigue") {
    const lv = levelsOf(fatigue, FATIGUE_LEVELS)
    const order = [...muscles].sort((a, b) => (fatigue[b] || 0) - (fatigue[a] || 0))
    return { levels: lv, ranked: { worked: order.filter((m) => (fatigue[m] || 0) > 0), missed: order.filter((m) => !(fatigue[m] > 0)) } }
  }
  if (mode === "recovery") {
    const lv: MuscleLevels = {}
    muscles.forEach((m: string) => {
      const v = fatigue[m] || 0
      lv[m] = v > 0.5 ? 4 : v >= 0.25 ? 2 : v > 0 ? 1 : 0
    })
    const order = [...muscles].sort((a, b) => (fatigue[a] || 0) - (fatigue[b] || 0))
    return { levels: lv, ranked: { worked: order.filter((m) => (fatigue[m] || 0) > 0), missed: order.filter((m) => !(fatigue[m] > 0)) } }
  }
  if (mode === "ready") {
    const lv = levelsOf(fatigue, FATIGUE_LEVELS)
    const order = [...muscles].sort((a, b) => (fatigue[a] || 0) - (fatigue[b] || 0))
    return { levels: lv, ranked: { worked: order.filter((m) => (fatigue[m] || 0) > 0), missed: order.filter((m) => !(fatigue[m] > 0)) } }
  }
  if (mode === "strength") {
    const lv = levelsOf(strength, STRENGTH_LEVELS)
    const order = [...muscles].sort((a, b) => (strength[b] || 0) - (strength[a] || 0))
    return { levels: lv, ranked: { worked: order, missed: [] } }
  }
  const lv = levelsOf(volume)
  return { levels: lv, ranked: rankOf(volume) }
}

/**
 * When Recovering is empty because everything trained is still above the
 * 0.50 fatigued edge, report how many are fatigued and roughly when the
 * closest one decays into the 25-50% recovering band (36h half-life).
 */
export const recoveryStallFor = (
  fatigue: MuscleLoad,
  muscles: string[],
  halfLifeMs: number,
): { count: number; eta: string } | null => {
  const fatigued = muscles.map((m: string) => fatigue[m] || 0).filter((v: number) => v > 0.5)
  if (fatigued.length === 0) return null
  const closest = Math.min(...fatigued)
  const raw = -Math.log(Math.max(1e-6, 1 - Math.min(0.99, closest)))
  const target = -Math.log(0.5)
  const hours = Math.max(1, Math.ceil((halfLifeMs / 3600000) * Math.log2(raw / target)))
  const eta = hours >= 48 ? `~${Math.round(hours / 24)}d` : `~${hours}h`
  return { count: fatigued.length, eta }
}
