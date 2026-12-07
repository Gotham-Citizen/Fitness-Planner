// Utils
import type { PresetDef, ResolvedPreset } from "../../../lib/presets/index"
import { getPreset, POPULAR_PRESET_IDS, resolvePreset } from "../../../lib/presets/index"

// Types
import type { Exercise } from "../../../types/exercise"

/** The resolved plan lists one Programs tab shows. */
export type ProgramSections = {
  popular: ResolvedPreset[]
  recommended: ResolvedPreset[]
}

const sectionsCache = new WeakMap<Exercise[], Map<string, ProgramSections>>()

const buildProgramSections = (exercises: Exercise[] | null | undefined, lang: string): ProgramSections => {
  const resolved = new Map<string, ResolvedPreset>()
  const resolveAll = (list: PresetDef[]) => list.map((preset) => {
    const hit = resolved.get(preset.id)
    if (hit) return hit
    const next = resolvePreset(preset, exercises || [], lang)
    resolved.set(preset.id, next)
    return next
  })
  return {
    // `filter(Boolean)` drops the ids that no longer name a preset; the predicate
    // says so in the type instead of leaving `null` in the list.
    popular: resolveAll(POPULAR_PRESET_IDS.map(getPreset).filter((preset): preset is PresetDef => Boolean(preset))),
    recommended: resolveAll([]),
  }
}

export const readProgramSectionsCache = (
  exercises: Exercise[] | null | undefined,
  lang: string,
): ProgramSections | undefined => {
  if (!exercises) return undefined
  return sectionsCache.get(exercises)?.get(lang)
}

export const getProgramSections = (
  exercises: Exercise[] | null | undefined,
  lang: string,
): ProgramSections => {
  if (!exercises) return buildProgramSections(exercises, lang)
  let byLang = sectionsCache.get(exercises)
  if (!byLang) {
    byLang = new Map()
    sectionsCache.set(exercises, byLang)
  }
  const hit = byLang.get(lang)
  if (hit) return hit
  const built = buildProgramSections(exercises, lang)
  byLang.set(lang, built)
  return built
}
