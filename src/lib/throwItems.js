// Shared throw-item rules. Kept framework-free so the sender buttons and the
// receiver animation use exactly the same catalogue and limits as the server.
export const THROW_ITEMS = {
  egg: { emoji: "🥚", name: "egg", color: "#f6c21a", core: "#e88f00", kind: "egg", drip: true },
  tomato: { emoji: "🍅", name: "tomato", color: "#d93a2b", core: "#8f1a12", kind: "tomato", drip: true },
  rose: { emoji: "🌹", name: "rose", color: "#ee5b86", core: "#c2185b", rose: true, drip: false },
  cabbage: { emoji: "🥬", name: "cabbage", color: "#7cc242", core: "#3f8f2e", leaf: true, drip: false },
}

export const THROW_TYPES = Object.keys(THROW_ITEMS)
export const MAX_THROW_COUNT = 10

export const clampThrowCount = (value) => {
  const parsed = Math.floor(Number(value))
  if (!Number.isFinite(parsed)) return 1
  return Math.min(MAX_THROW_COUNT, Math.max(1, parsed))
}

export const throwItem = (type) => THROW_ITEMS[type] || THROW_ITEMS.egg
