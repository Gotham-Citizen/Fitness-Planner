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
  return [
    ...parts.filter((p) => p.id !== "full-body"),
    ...parts.filter((p) => p.id === "full-body"),
  ]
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
