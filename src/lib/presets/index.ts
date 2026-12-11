// Preset-workout library: curated, goal-oriented routines resolved against
// the live exercise catalog. Barrel for the preset data modules plus the
// resolution/filter/payload logic used by the Presets browser, the Home
// showcase, and the plan generator.
import {
  BODY_PART_TARGETS,
  bodyPartName,
  PRESET_BODY_PARTS,
  presetBodyPart,
  QUESTIONNAIRE_FOCUS,
} from "./bodyParts"
import { BUILD_PRESETS } from "./build"
import { COVERAGE_PRESETS } from "./coverage"
import { ENDURANCE_PRESETS } from "./endurance"
import { FOCUS_PRESETS } from "./focus"
import {
  equipmentMeta,
  goalMeta,
  levelMeta,
  PRESET_EQUIPMENT,
  PRESET_GOALS,
  PRESET_LEVELS,
} from "./goals"
import type { Localized } from "./localize"
import { SLIM_PRESETS } from "./slim"
import { STRENGTH_PRESETS } from "./strength"
import { titleCase } from "../muscles"

import i18n from "../../utils/i18n"
import { normalizeLang } from "../../utils/locale"

// Types
import type { Exercise } from "../../types/exercise"
import type { UserQuestionnaire } from "../../types/user"

export {
  BODY_PART_TARGETS,
  bodyPartName,
  equipmentMeta,
  goalMeta,
  levelMeta,
  PRESET_BODY_PARTS,
  PRESET_EQUIPMENT,
  PRESET_GOALS,
  PRESET_LEVELS,
  presetBodyPart,
  QUESTIONNAIRE_FOCUS,
}

/** One movement slot of a preset, before it is resolved against the catalog. */
export type PresetSlot = {
  /** Dataset exercise name (resolved later), or an already-resolved exercise. */
  exercise: string
  sets: number
  reps: string
  restSecs?: number
}

/** A curated preset plan as the data modules declare it. */
export type PresetDef = {
  id: string
  goal: string
  equipment: string
  /** "full-body" | "upper" | "lower" | "push" | "pull" | "legs" … */
  split?: string
  level?: string
  durationMin?: number
  name: Localized
  desc?: Localized
  /** Dataset targets the plan covers, for the muscle-group chips. */
  focus?: string[]
  slots: PresetSlot[]
}

/** A preset slot after `resolvePreset`: the catalog row (or null) plus its name. */
export type ResolvedSlot = Omit<PresetSlot, "exercise"> & {
  exercise: Exercise | null
  exerciseName: string
}

export const PRESETS: PresetDef[] = [
  ...STRENGTH_PRESETS,
  ...BUILD_PRESETS,
  ...SLIM_PRESETS,
  ...ENDURANCE_PRESETS,
  ...FOCUS_PRESETS,
  ...COVERAGE_PRESETS,
]

/** One preset plan as the catalog defines it. */
export type Preset = PresetDef

export const getPreset = (id: string): PresetDef | null => PRESETS.find((p) => p.id === id) || null

// --- Body-part showcase ---------------------------------------------------
// The taxonomy (PRESET_BODY_PARTS, presetBodyPart, bodyPartName) lives in
// ./bodyParts.js and is re-exported above so the coverage preset module can
// use it without a circular import.

// Fallback chain when the exact equipment tier has no match: dumbbell users
// can fall back to bands then bodyweight; band users to bodyweight moves
// (pull-ups/chin-ups live in that pool). Shared with the plan generator.
export const EQUIPMENT_FALLBACK: Record<string, string[]> = {
  dumbbell: ["dumbbell", "band", "bodyweight"],
  bodyweight: ["bodyweight"],
  band: ["band", "bodyweight"],
  gym: ["gym", "dumbbell", "band", "bodyweight"],
}

// Questionnaire answer ranges shared by the signup wizard (AuthView) and the
// retake questionnaire (QuestionnaireView) so both always offer the same
// choices. Keep in sync with the server's normalizeQuestionnaire validation.
export const QUESTIONNAIRE_DAYS = [1, 2, 3, 4, 5, 6]
export const QUESTIONNAIRE_SESSION_MINUTES = [30, 45, 60, 90, 120, 150, 180]

// Curated "Popular" picks for the Home showcase — the classic routines.
export const POPULAR_PRESET_IDS = [
  "strength-fb-a",
  "build-push",
  "build-pull",
  "build-legs",
  "slim-circuit-bodyweight",
  "build-upper",
  "focus-chest-gym",
  "focus-core-bodyweight",
]

/** The questionnaire fields the recommendation + plan generator read. */
export type PlanAnswers = {
  goal?: string | null
  equipment?: string | null
  focus?: readonly string[] | null
  experience?: string | null
  daysPerWeek?: number | null
  days?: number | null
  sessionMinutes?: number | null
  /** How the plan repeats: fixed weekdays, or a rotation from the start day. */
  scheduleMode?: "fixed" | "rotation" | null
  /** Rest days appended to a rotation cycle. */
  restDays?: number | string | null
  /** Training days the signup wizard collected. */
  workoutDays?: number | null
}

// "Recommended for you": presets matching the saved questionnaire answers —
// focus areas first, then the equipment tier (with fallback). Returns up to
// `limit` presets, empty when there are no answers yet.
export const recommendPresets = (
  answers: PlanAnswers | null | undefined,
  limit = 6,
): PresetDef[] => {
  if (!answers || !answers.goal) return []
  const tiers = EQUIPMENT_FALLBACK[answers.equipment || ""] || EQUIPMENT_FALLBACK.gym
  const matching = PRESETS.filter((p) => p.goal === answers.goal)
  const focusTargets = new Set<string>(
    (answers.focus || [])
      .filter((f) => Boolean(f) && f !== "full-body")
      .flatMap((f) => (BODY_PART_TARGETS as Record<string, string[] | undefined>)[f] || []),
  )
  const byFocus = focusTargets.size
    ? matching.filter(
        (p) => presetBodyPart(p) !== "full-body" && (p.focus || []).some((tg) => focusTargets.has(tg)),
      )
    : []
  const byTier = tiers.flatMap((tier) =>
    matching.filter((p) => p.equipment === tier && !byFocus.includes(p)),
  )
  const rest = matching.filter((p) => !byFocus.includes(p) && !byTier.includes(p))
  return [...byFocus, ...byTier, ...rest].slice(0, limit)
}

// Group presets by their focus body part, keeping the PRESET_BODY_PARTS
// order. Empty groups are skipped by the caller.
export const groupPresetsByBodyPart = (
  presets: readonly PresetDef[],
): { part: string; presets: PresetDef[] }[] => {
  const groups = new Map<string, PresetDef[]>(
    PRESET_BODY_PARTS.map((p): [string, PresetDef[]] => [p.id, []]),
  )
  for (const preset of presets) {
    groups.get(presetBodyPart(preset))?.push(preset)
  }
  return PRESET_BODY_PARTS
    .map((part) => ({ part: part.id, presets: groups.get(part.id) || [] }))
    .filter((group) => group.presets.length > 0)
}

// --- Localization helpers -------------------------------------------------
// Curated preset content is inline multilingual ({ en, zh, es }); dataset
// taxonomy (focus targets) reuses the shared muscles.target dictionary.

const localizedText = (value: Localized | undefined, lang?: string): string => {
  const l = normalizeLang(lang)
  return value?.[l] || value?.en || value?.zh || ""
}

/** The text a preset carries, whether it is a raw def or already resolved. */
type PresetText = { name: Localized; desc?: Localized }

export const presetName = (preset: PresetText | null | undefined, lang?: string): string =>
  localizedText(preset?.name, lang)

export const presetDesc = (preset: PresetText | null | undefined, lang?: string): string =>
  localizedText(preset?.desc, lang)

export const goalName = (goalId: string, lang?: string): string => {
  const meta = goalMeta(goalId) as { name?: Localized } | null | undefined
  if (!meta) return goalId
  return localizedText(meta.name, lang) || goalId
}

export const equipmentName = (equipmentId: string, lang?: string): string => {
  const meta = equipmentMeta(equipmentId) as { name?: Localized } | null | undefined
  if (!meta) return equipmentId
  return localizedText(meta.name, lang) || equipmentId
}

// A preset may carry no level at all; the badge then stays empty.
export const levelName = (levelId?: string | null, lang?: string): string => {
  const meta = levelId ? (levelMeta(levelId) as { name?: Localized } | null | undefined) : null
  if (!meta) return levelId || ""
  return localizedText(meta.name, lang) || levelId || ""
}

// Localized dataset target label ("pectorals" -> 胸大肌 / pectorales).
export const focusLabel = (target: string, lang?: string): string => {
  if (normalizeLang(lang) !== "en") {
    return i18n.t(`muscles.target.${target}`, { defaultValue: "" }) || titleCase(target)
  }
  return titleCase(target)
}

export const focusLabels = (
  targets: readonly string[] | null | undefined,
  lang?: string,
): string[] => (targets || []).map((tg) => focusLabel(tg, lang))

// --- Resolution against the live exercise catalog -------------------------
// Preset slots reference dataset exercise names. Resolution is exact-name
// first, then substring match, so presets survive minor dataset drift and
// custom exercises never shadow library movements unexpectedly.

const nameKey = (name: unknown): string => String(name || "").trim().toLowerCase().replace(/\s+/g, " ")

export const resolveExercise = (
  exercises: Exercise[] | null | undefined,
  exerciseName: string | null | undefined,
): Exercise | null => {
  if (!exercises || !exerciseName) return null
  const key = nameKey(exerciseName)
  if (!key) return null
  const exact = exercises.find((ex) => nameKey(ex.name) === key)
  if (exact) return exact
  // Custom exercises first may shadow library rows; prefer library (user-less).
  const substring = exercises.filter((ex) => nameKey(ex.name).includes(key))
  const library = substring.find((ex) => String(ex.id).startsWith("custom-") === false)
  return library || substring[0] || null
}

/** A preset after resolution: opened slots plus the display extras. */
export type ResolvedPreset = Omit<PresetDef, "slots"> & {
  slots: ResolvedSlot[]
  goalIcon: string
  availableCount: number
  totalCount: number
  focusLabels: string[]
}

// Resolve every slot; unavailable slots keep `exercise: null` so the UI can
// grey them out and list creation can skip them.
export const resolvePreset = (
  preset: PresetDef,
  exercises: Exercise[] | null | undefined,
  lang = "en",
): ResolvedPreset => {
  const slots: ResolvedSlot[] = (preset.slots || []).map((slot) => ({
    ...slot,
    // Keep the referenced dataset name for display when resolution misses.
    exerciseName: slot.exercise,
    exercise: resolveExercise(exercises, slot.exercise),
  }))
  return {
    ...preset,
    slots,
    goalIcon: (goalMeta(preset.goal) as { icon?: string } | null | undefined)?.icon ?? "🏋️",
    availableCount: slots.filter((s) => s.exercise != null).length,
    totalCount: slots.length,
    focusLabels: focusLabels(preset.focus, lang),
  }
}

// --- Filtering ------------------------------------------------------------

export type PresetFilter = {
  goal?: string | null
  equipment?: string | null
  focus?: string | null
}

export const filterPresets = ({ goal = null, equipment = null, focus = null }: PresetFilter = {}): PresetDef[] =>
  PRESETS.filter((p) => {
    if (goal && p.goal !== goal) return false
    if (equipment && p.equipment !== equipment) return false
    if (focus && !(p.focus || []).includes(focus)) return false
    return true
  })

// Distinct focus targets across the filtered set (for the muscle-group chips).
export const presetFocusOptions = (presets: readonly PresetDef[]): string[] => {
  const seen = new Map<string, number>()
  for (const p of presets) {
    for (const tg of p.focus || []) seen.set(tg, (seen.get(tg) || 0) + 1)
  }
  return [...seen.keys()]
}

// --- List-creation payload ------------------------------------------------
// Applies ACSM progression-model adjustments for training status:
// beginners cap sets at 3 (8-12 RM loading); advanced adds a set to the two
// heaviest compound slots. Short sessions trim trailing accessory slots.

const clampRest = (secs?: number | null): number => {
  const n = Number(secs)
  return Number.isFinite(n) ? Math.min(1800, Math.max(5, Math.round(n))) : 60
}

export type SlotAdjustments = {
  experience?: string | null
  sessionMinutes?: number | null
}

export const adjustSlots = (
  slots: readonly PresetSlot[],
  { experience = null, sessionMinutes = null }: SlotAdjustments = {},
): PresetSlot[] => {
  let out = slots.map((s) => ({ ...s }))
  if (experience === "beginner") {
    out = out.map((s, i) => (i < 2 ? { ...s, sets: Math.min(s.sets, 3) } : { ...s, sets: Math.min(s.sets, 2) }))
  } else if (experience === "advanced") {
    out = out.map((s, i) => (i < 2 ? { ...s, sets: s.sets + 1 } : s))
  }
  if (sessionMinutes === 30) out = out.slice(0, 4)
  else if (sessionMinutes === 45) out = out.slice(0, 5)
  return out
}

// A slot on its way into a payload: raw name, or an already-resolved exercise.
type PayloadSlot = Omit<Partial<PresetSlot>, "exercise"> & {
  exercise?: string | Exercise | null
  exerciseName?: string | null
  sets?: number
  reps?: string
}

// Build the POST /api/workoutlists payload for one resolved preset day.
// Accepts both raw presets (slot.exercise is a catalog name) and presets
// already resolved by resolvePreset (slot.exercise is an exercise object and
// the original name lives in slot.exerciseName).
const slotExercise = (
  slot: PayloadSlot,
  catalog: Exercise[] | null | undefined,
): Exercise | null => {
  const reference = slot?.exercise
  if (reference && typeof reference === "object") return reference
  return resolveExercise(catalog, slot?.exerciseName ?? reference)
}

export type ListPayloadExercise = {
  exerciseId: Exercise["id"]
  prescribedSets: number
  prescribedReps: string
  restSecs: number
}

export type ListPayload = { name: string; exercises: ListPayloadExercise[] }

export type BuildListOptions = SlotAdjustments & { name?: string | null; lang?: string }

export const buildListPayload = (
  preset: PresetDef,
  exercises: Exercise[] | null | undefined,
  { experience = null, sessionMinutes = null, name = null, lang = "en" }: BuildListOptions = {},
): ListPayload => {
  const slots = adjustSlots(preset.slots || [], { experience, sessionMinutes })
  const resolved = slots
    .map((slot): ListPayloadExercise | null => {
      const ex = slotExercise(slot, exercises)
      if (!ex?.id) return null
      return {
        exerciseId: ex.id,
        prescribedSets: slot.sets,
        prescribedReps: slot.reps,
        restSecs: clampRest(slot.restSecs),
      }
    })
    .filter((entry): entry is ListPayloadExercise => entry !== null)
  return {
    name: name || presetName(preset, lang),
    exercises: resolved,
  }
}

/**
 * Normalizes a stored questionnaire row (the API can return numbers as
 * strings) into the shape the recommender reads.
 */
export const toPlanAnswers = (q: UserQuestionnaire | null | undefined): PlanAnswers | null => {
  if (!q) return null
  const num = (value: number | string | null | undefined): number | null => {
    if (value === null || value === undefined || value === "") return null
    const n = Number(value)
    return Number.isFinite(n) ? n : null
  }
  const mode: PlanAnswers["scheduleMode"] =
    q.scheduleMode === "rotation" ? "rotation" : q.scheduleMode === "fixed" ? "fixed" : null
  return {
    goal: q.goal ?? null,
    equipment: q.equipment ?? null,
    focus: q.focus ?? null,
    experience: q.experience ?? null,
    daysPerWeek: num(q.daysPerWeek),
    sessionMinutes: num(q.sessionMinutes),
    scheduleMode: mode,
    restDays: q.restDays ?? null,
    workoutDays: q.workoutDays ?? null,
  }
}
