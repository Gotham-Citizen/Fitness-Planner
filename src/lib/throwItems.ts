// Shared throw-item rules. Kept framework-free so the sender buttons and the
// receiver animation use exactly the same catalogue and limits as the server.

export type ThrowType = "egg" | "tomato" | "rose" | "cabbage"

export type ThrowItem = {
  emoji: string
  name: string
  color: string
  core: string
  drip: boolean
  kind?: string
  rose?: boolean
  leaf?: boolean
}

export const THROW_ITEMS: Record<ThrowType, ThrowItem> = {
  egg: { emoji: "🥚", name: "egg", color: "#f6c21a", core: "#e88f00", kind: "egg", drip: true },
  tomato: { emoji: "🍅", name: "tomato", color: "#d93a2b", core: "#8f1a12", kind: "tomato", drip: true },
  rose: { emoji: "🌹", name: "rose", color: "#ee5b86", core: "#c2185b", rose: true, drip: false },
  cabbage: { emoji: "🥬", name: "cabbage", color: "#7cc242", core: "#3f8f2e", leaf: true, drip: false },
}

export const THROW_TYPES = Object.keys(THROW_ITEMS) as ThrowType[]
export const MAX_THROW_COUNT = 10

export const clampThrowCount = (value: unknown): number => {
  const parsed = Math.floor(Number(value))
  if (!Number.isFinite(parsed)) return 1
  return Math.min(MAX_THROW_COUNT, Math.max(1, parsed))
}

/** The catalogue entry for `type`; anything unknown falls back to the egg. */
export const throwItem = (type: string): ThrowItem => THROW_ITEMS[type as ThrowType] || THROW_ITEMS.egg
