// Libraries
import { pinyin } from "pinyin-pro"

// Utils
import {
  bodyPartName,
  equipmentName,
  focusLabel,
  goalName,
  PRESET_BODY_PARTS,
  presetBodyPart,
  type PresetDef,
  presetDesc,
  presetName,
} from "../../../lib/presets/index"

export const PROGRAM_TABS = [
  { id: "popular", key: "presets.tabPopular" },
  { id: "recommended", key: "presets.tabRecommended" },
  { id: "goals", key: "presets.tabGoals" },
  { id: "bodyparts", key: "presets.tabBody" },
  { id: "cardio", key: "presets.tabCardio" },
]

export const GOAL_CHIPS = [
  { id: "build", label: (lang: string) => goalName("build", lang) },
  { id: "strength", label: (lang: string) => goalName("strength", lang) },
  { id: "slim", label: (lang: string) => goalName("slim", lang) },
]

export const BODY_PART_CHIPS = () => {
  const parts = PRESET_BODY_PARTS.filter((p) => p.id !== "cardio")
  const full = parts.find((p) => p.id === "full-body")
  const rest = parts.filter((p) => p.id !== "full-body")
  return full ? [...rest, full] : rest
}

const getPinyinFields = (nameZh: string) => {
  if (!nameZh) return { full: "", initials: "" }
  const full = pinyin(nameZh, { toneType: "none", type: "array", v: true }).join("").toLowerCase()
  const initials = pinyin(nameZh, { pattern: "first", toneType: "none", type: "array", v: true }).join("").toLowerCase()
  return { full, initials }
}

export const matchesPinyin = (preset: PresetDef | null | undefined, q: string) => {
  const nameZh = preset?.name?.zh || ""
  if (!nameZh) return false
  const { full, initials } = getPinyinFields(nameZh)
  if (full && full.includes(q)) return true
  if (initials && initials.startsWith(q)) return true
  return false
}

export const programHaystack = (preset: PresetDef, lang: string) => [
  presetName(preset, "en"),
  presetName(preset, "zh"),
  presetName(preset, "es"),
  presetDesc(preset, "en"),
  presetDesc(preset, "zh"),
  presetDesc(preset, "es"),
  goalName(preset.goal, "en"),
  goalName(preset.goal, "zh"),
  goalName(preset.goal, "es"),
  bodyPartName(presetBodyPart(preset), "en"),
  bodyPartName(presetBodyPart(preset), "zh"),
  bodyPartName(presetBodyPart(preset), "es"),
  equipmentName(preset.equipment, "en"),
  equipmentName(preset.equipment, "zh"),
  equipmentName(preset.equipment, "es"),
  preset.split,
  ...(preset.focus || []).map((f: string) => focusLabel(f, lang)),
].join(" ").toLowerCase()
