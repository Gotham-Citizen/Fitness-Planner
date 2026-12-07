// Shared throw-burst parameters. Both the sender's avatar residue and the
// receiver's full-screen animation render from this one spec; only the target
// size (avatar vs phone-sized stage) differs.

// Utils
import { THROW_ITEMS } from "../lib/index"

// Constants
export const MAX_COUNT = 10
export const FLY_MS = 1500
export const DRIP_MS = 1800
export const BURST_MS = 4500
export const POP_MS = 420
export const MAX_BURST_SIZE = 240

const PETAL_COLORS = ["#ee5b86", "#f48fb1", "#ff7aa2", "#c2185b", "#f8bbd0"]
const LEAF_COLORS = ["#7cc242", "#a5d86e", "#5fa832", "#c8e6a0", "#3f8f2e"]

/** Where a burst lands in the stage, relative to it. */
export type BurstPosition = {
  x: number
  y: number
  s: number
  rotation: number
  fromLeft: boolean
}

/** One drip running down an egg splat. */
export type EggDrip = {
  key: number
  offset: number
  width: number
  length: number
  delay: number
  duration: number
}

export type EggSpec = {
  radius: number
  path: string
  drips: EggDrip[]
  yolk: { size: number; left: number; top: number; fall: number }
}

/** One blob of a tomato splat. */
export type TomatoBlob = {
  key: number
  width: number
  height: number
  left: number
  top: number
  color: string
}

export type TomatoSpec = {
  blobs: TomatoBlob[]
  drip: { height: number; duration: number }
  stem: { size: number; left: number; top: number; rotate: number; path: string }
}

/** One flying petal or leaf. */
export type BurstPetal = {
  key: number
  size: number
  color: string
  dx: number
  dy: number
  drift: number
  fall: number
  rotation: number
  halfRotation: number
  duration: number
}

export type BurstKind = "rose" | "cabbage" | "egg" | "tomato"

/** Everything both the sender effect and the receiver animation need. */
export type BurstSpec = BurstPosition & {
  item: string
  index: number
  count: number
  width: number
  height: number
  kind: BurstKind
  egg: EggSpec | null
  tomato: TomatoSpec | null
  petals: BurstPetal[] | null
}

/** The subset of a THROW_ITEMS row this module reads. */
type ThrowItemConfig = { kind?: string; rose?: boolean; leaf?: boolean; emoji?: string }

export const rnd = (index: number, seed: number): number => {
  const value = Math.sin(index * 12.9898 + seed * 78.233) * 43758.5453
  return value - Math.floor(value)
}

export const blobPath = (radius: number, seed: number, points = 9): string => {
  const coords: [number, number][] = Array.from({ length: points }, (_, index) => {
    const angle = (index / points) * Math.PI * 2
    const r = radius * (0.72 + rnd(seed, index + 100) * 0.4 + (index % 3 === 0 ? 0.12 : 0))
    return [Math.cos(angle) * r, Math.sin(angle) * r * 0.92]
  })
  let path = `M${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)}`
  for (let index = 0; index < points; index += 1) {
    const p0 = coords[(index - 1 + points) % points]
    const p1 = coords[index]
    const p2 = coords[(index + 1) % points]
    const p3 = coords[(index + 2) % points]
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    path += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
  }
  return `${path}Z`
}

export const stepMs = (count: number): number => (count <= 3 ? 1600 : count <= 6 ? 1200 : 900)

export const place = (index: number, count: number, width: number, height: number): BurstPosition => {
  const g = (seed: number): number => (rnd(index, seed) + rnd(index, seed + 10) + rnd(index, seed + 20) - 1.5) * 2
  const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))
  return {
    x: width * clamp(0.5 + (index % 2 ? -1 : 1) * Math.abs(g(1)) * 0.26, 0.1, 0.9),
    y: height * clamp(0.5 + ((index >> 1) % 2 ? -1 : 1) * Math.abs(g(2)) * 0.25, 0.12, 0.88),
    s: width * Math.max(0.4, 0.62 - count * 0.02) * (0.9 + rnd(index, 3) * 0.25),
    rotation: Math.round(rnd(index, 4) * 360),
    fromLeft: index % 2 === 0,
  }
}

const TOMATO_STEM_PATH = `${Array.from({ length: 10 }, (_, key) => {
  const angle = (key * Math.PI) / 5 - Math.PI / 2
  const radius = key % 2 ? 16 : 46
  return `${key ? "L" : "M"}${(Math.cos(angle) * radius).toFixed(1)},${(Math.sin(angle) * radius).toFixed(1)}`
}).join("")}Z`

const itemKind = (item: string): BurstKind => {
  const catalogue = THROW_ITEMS as Record<string, ThrowItemConfig>
  const cfg = catalogue[item] || catalogue.egg
  if (cfg.rose) return "rose"
  if (cfg.leaf) return "cabbage"
  return cfg.kind === "egg" ? "egg" : "tomato"
}

const eggSpec = (index: number, size: number): EggSpec => {
  const three = rnd(index, 69) > 0.4
  const bases = three ? [-0.24, 0.02, 0.26] : [-0.16, 0.2]
  return {
    radius: size * 0.62,
    path: blobPath(size * 0.62, index),
    drips: bases.map((base, key) => {
      const start = 0.02 + key * 0.12 + rnd(index, 86 + key) * 0.1
      return {
        key,
        offset: base + (rnd(index, 70 + key) - 0.5) * 0.1,
        width: Math.min(13, Math.max(6, size * 0.07)) * (0.7 + rnd(index, 74 + key) * 0.4),
        length: size * (0.35 + rnd(index, 78 + key) * 0.65),
        delay: start * DRIP_MS,
        duration: (Math.min(0.98, start + 0.5 + rnd(index, 82 + key) * 0.4) - start) * DRIP_MS,
      }
    }),
    yolk: {
      size: size * 0.38,
      left: -size * 0.19 + (rnd(index, 6) - 0.5) * size * 0.12,
      top: -size * 0.19,
      fall: size * 0.2,
    },
  }
}

const tomatoSpec = (index: number, size: number): TomatoSpec => ({
  blobs: [
    { key: 0, width: size, height: size * 0.9, left: -size / 2, top: -size * 0.45, color: "#d93a2b" },
    { key: 1, width: size * 0.5, height: size * 0.5, left: -size * 0.62, top: -size * 0.15, color: "#d93a2b" },
    { key: 2, width: size * 0.42, height: size * 0.42, left: size * 0.2, top: -size * 0.6, color: "#d93a2b" },
    { key: 3, width: size * 0.35, height: size * 0.35, left: size * 0.28, top: size * 0.1, color: "#d93a2b" },
    { key: 4, width: size * 0.4, height: size * 0.4, left: -size * 0.2, top: -size * 0.2, color: "#8f1a12" },
  ],
  drip: { height: size * (0.5 + rnd(index, 5)), duration: DRIP_MS },
  stem: {
    size: size * 0.34,
    left: (rnd(index, 61) - 0.5) * size * 0.4 - size * 0.17,
    top: (rnd(index, 62) - 0.5) * size * 0.35 - size * 0.17,
    rotate: Math.round(rnd(index, 63) * 360),
    path: TOMATO_STEM_PATH,
  },
})

const petalSpec = (
  kind: "rose" | "cabbage",
  index: number,
  count: number,
  width: number,
  height: number,
  scale: number,
): BurstPetal[] => {
  const total = kind === "cabbage" ? (count > 6 ? 10 : 14) : (count > 6 ? 12 : 16)
  const colors = kind === "cabbage" ? LEAF_COLORS : PETAL_COLORS
  return Array.from({ length: total }, (_, key) => {
    const angle = rnd(index, key + 40) * Math.PI * 2
    const radius = 60 + rnd(index, key + 50) * width * 0.42
    const rotation = Math.round(rnd(index, key + 60) * 720 - 360)
    return {
      key,
      size: (kind === "cabbage" ? 24 + rnd(index, key + 30) * 22 : 14 + rnd(index, key + 30) * 14) * scale,
      color: colors[key % colors.length],
      dx: Math.cos(angle) * radius,
      dy: Math.sin(angle) * radius * 0.8,
      drift: (rnd(index, key + 70) - 0.5) * 60 * scale,
      fall: height * 0.28 + rnd(index, key + 80) * height * 0.15,
      rotation,
      halfRotation: rotation / 2,
      duration: BURST_MS + rnd(index, key + 90) * 1200,
    }
  })
}

export type BuildBurstSpecArgs = {
  item: string
  index: number
  count?: number
  width: number
  height: number
}

export const buildBurstSpec = ({ item, index, count = 1, width, height }: BuildBurstSpecArgs): BurstSpec => {
  const kind = itemKind(item)
  const position = place(index, count, width, height)
  // Scatter uses the full viewport, but the splat core itself stays readable
  // on large screens instead of scaling to an enormous single blob.
  const size = Math.min(position.s, MAX_BURST_SIZE)
  const petalScale = Math.max(1, Math.min(1.6, width / 420))
  return {
    item,
    index,
    count,
    width,
    height,
    kind,
    ...position,
    s: size,
    egg: kind === "egg" ? eggSpec(index, size) : null,
    tomato: kind === "tomato" ? tomatoSpec(index, size) : null,
    petals: kind === "rose" || kind === "cabbage"
      ? petalSpec(kind, index, count, width, height, petalScale)
      : null,
  }
}
