// Libraries
import { pinyin } from "pinyin-pro"

// Types
import type { PresetDef } from "../../../lib/presets/index"

// Pinyin lookup is loaded on demand by ProgramsView, so the large pinyin
// dictionaries stay out of the planner chunk.
const cache = new Map<string, { full: string; initials: string }>()

export const getPinyinFields = (nameZh: string) => {
  if (!nameZh) return { full: "", initials: "" }
  const hit = cache.get(nameZh)
  if (hit) return hit
  const full = pinyin(nameZh, { toneType: "none", type: "array", v: true }).join("").toLowerCase()
  const initials = pinyin(nameZh, { pattern: "first", toneType: "none", type: "array", v: true }).join("").toLowerCase()
  const fields = { full, initials }
  cache.set(nameZh, fields)
  return fields
}

export const matchesPinyin = (preset: PresetDef | null | undefined, q: string) => {
  const nameZh = preset?.name?.zh || ""
  if (!nameZh) return false
  const { full, initials } = getPinyinFields(nameZh)
  if (full && full.includes(q)) return true
  if (initials && initials.startsWith(q)) return true
  return false
}
