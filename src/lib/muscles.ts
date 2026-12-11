import { approximateScore } from "./search"

import i18n from "../utils/i18n"
import { normalizeLang } from "../utils/locale"

// Types
import type { Exercise } from "../types/exercise"

/** A sub-muscle row of the library hierarchy. */
export type HierarchyTarget = {
  name: string
  label: string
  count: number
  exercises: Exercise[]
}

/** A body-part row of the library hierarchy. */
export type HierarchyCategory = {
  name: string
  label: string
  count: number
  targets: HierarchyTarget[]
}

const LABEL_OVERRIDES: Record<string, string> = {
  abs: "Abs",
  pectorals: "Pectorals",
  delts: "Delts",
  lats: "Lats",
  traps: "Traps",
  quads: "Quads",
  calves: "Calves",
}

const CATEGORY_ORDER: string[] = [
  "neck",
  "shoulders",
  "chest",
  "back",
  "upper arms",
  "lower arms",
  "waist",
  "upper legs",
  "lower legs",
  "cardio",
]

const TARGET_ORDER: Record<string, string[]> = {
  "upper legs": ["glutes", "adductors", "abductors", "quads", "hamstrings"],
  back: ["upper back", "lats", "traps", "spine"],
  waist: ["abs"],
  "lower legs": ["calves"],
  chest: ["pectorals", "serratus anterior"],
  "upper arms": ["biceps", "triceps"],
  cardio: ["cardiovascular system"],
  shoulders: ["delts"],
  "lower arms": ["forearms"],
  neck: ["levator scapulae"],
}

export const titleCase = (value: string): string => {
  if (LABEL_OVERRIDES[value]) return LABEL_OVERRIDES[value]
  return value
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

// Localized display labels for the exercise taxonomy. English falls back to
// the title-cased key; Chinese/Spanish come from utils/locales (muscles.*).
const dictLookup = (section: string, key: string, fallback: string): string => {
  const lang = normalizeLang(i18n.language)
  if (lang === "en") return fallback
  // Lowercase so title-cased labels ('Upper Arms') resolve like raw keys.
  const k = String(key || "").toLowerCase()
  const v = i18n.t(`muscles.${section}.${k}`, { defaultValue: "" })
  return v || fallback
}

export const localizedCategory = (name: string | null | undefined): string => {
  if (!name) return ""
  return dictLookup("category", name, titleCase(name))
}

export const localizedTarget = (name: string | null | undefined): string => {
  if (!name) return ""
  return dictLookup("target", name, titleCase(name))
}

export const localizedEquipment = <T extends string | null | undefined>(value: T): T | string => {
  if (!value) return value
  return dictLookup("equipment", String(value).toLowerCase(), value)
}

export const localizedMuscleGroup = <T extends string | null | undefined>(value: T): T | string => {
  if (!value) return value
  return dictLookup("group", String(value).toLowerCase(), titleCase(String(value)))
}

/** Only the name fields the display helpers read. */
export type ExerciseNames = {
  name?: string | null
  nameZh?: string | null
  nameEs?: string | null
}

/** Exercise display name in the UI language (zh/es fall back to English). */
export const exerciseName = (ex: ExerciseNames | null | undefined, lang?: string): string => {
  const l = normalizeLang(lang || "en")
  if (l === "zh" && ex?.nameZh) return ex.nameZh
  if (l === "es" && ex?.nameEs) return ex.nameEs
  return ex?.name ?? ""
}

/**
 * Alphabetical compare for exercises: names starting with a digit
 * (e.g. "3/4 sit-up") sort after letter names; then locale-aware compare.
 */
export const alphaCompare = (a: ExerciseNames, b: ExerciseNames, lang?: string): number => {
  const nameA = exerciseName(a, lang)
  const nameB = exerciseName(b, lang)
  const aDigit = /^\d/.test(nameA)
  const bDigit = /^\d/.test(nameB)
  if (aDigit && !bDigit) return 1
  if (!aDigit && bDigit) return -1
  return nameA.localeCompare(nameB, normalizeLang(lang))
}

export const mediaUrl = (relPath?: string | null): string => {
  if (!relPath || typeof relPath !== "string") return ""
  // Absolute URLs (custom-exercise GIF links) pass through only when they are
  // plain http(s) without credentials — never javascript:/data:/etc.
  if (/^https?:\/\//i.test(relPath)) {
    try {
      const url = new URL(relPath)
      if (url.username || url.password) return ""
      return url.href
    } catch {
      return ""
    }
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(relPath)) return ""
  const base = import.meta.env.BASE_URL || "/"
  return `${base}${relPath.replace(/^\.?[/\\]/, "")}`
}

/**
 * Ordered steps for a movement, with the language fallback chain shared by the
 * library detail view and the active session: prefer the active language's
 * numbered steps, then English's, and only fall back to prose when no step list
 * exists at all (custom exercises created via the prose form).
 * Returns { steps: string[], prose: string } so callers can render a numbered
 * list, a paragraph, or their "no instructions" hint without repeating the
 * chain.
 */
export const movementInstructions = (
  ex: (Exercise & ExerciseNames) | null | undefined,
  lang?: string,
): { steps: string[]; prose: string } => {
  const l = normalizeLang(lang)
  const stepsFor = (code: string): string[] => {
    const raw = ex?.instruction_steps?.[code]
    if (!Array.isArray(raw)) return []
    return raw.filter((step) => typeof step === "string" && step.trim())
  }
  const steps = stepsFor(l).length > 0 ? stepsFor(l) : stepsFor("en")
  const proseFor = (code: string): string => {
    const byLang = ex?.instructions
    if (!byLang || typeof byLang === "string") return typeof byLang === "string" ? byLang.trim() : ""
    const raw = byLang[code]
    return typeof raw === "string" ? raw.trim() : ""
  }
  const prose = proseFor(l) || proseFor("en")
  return { steps, prose }
}

export const buildHierarchy = (
  exercises: Exercise[],
  sortMode: string | null,
  lang = "en",
): HierarchyCategory[] => {
  const byCategory = new Map<string, Map<string, Exercise[]>>()

  for (const ex of exercises) {
    const category = ex.category ?? ""
    if (!byCategory.has(category)) byCategory.set(category, new Map())
    const targets = byCategory.get(category)!
    const target = ex.target ?? ""
    if (!targets.has(target)) targets.set(target, [])
    targets.get(target)!.push(ex)
  }

  const orderIndex = (list: readonly string[], key: string): number => {
    const i = list.indexOf(key)
    return i === -1 ? list.length : i
  }

  const sortExercises = (exs: Exercise[]): Exercise[] => {
    if (sortMode === "difficulty") {
      return exs.slice().sort((a, b) => {
        const diffA = a.difficulty ?? 1
        const diffB = b.difficulty ?? 1
        if (diffA !== diffB) return diffA - diffB
        return exerciseName(a, lang).localeCompare(exerciseName(b, lang), normalizeLang(lang))
      })
    }
    return exs.slice().sort((x, y) => exerciseName(x, lang).localeCompare(exerciseName(y, lang), normalizeLang(lang)))
  }

  const categories = [...byCategory.keys()].sort((a, b) => {
    const ia = orderIndex(CATEGORY_ORDER, a)
    const ib = orderIndex(CATEGORY_ORDER, b)
    return ia !== ib ? ia - ib : a.localeCompare(b)
  })

  return categories.map((category) => {
    const targetsMap = byCategory.get(category)!
    const order = TARGET_ORDER[category] || []

    const targetNames = [...targetsMap.keys()].sort((a, b) => {
      const ia = orderIndex(order, a)
      const ib = orderIndex(order, b)
      return ia !== ib ? ia - ib : a.localeCompare(b)
    })

    const targets: HierarchyTarget[] = targetNames.map((name) => {
      const exs = targetsMap.get(name)!
      return {
        name,
        label: titleCase(name),
        count: exs.length,
        exercises: sortExercises(exs),
      }
    })

    return {
      name: category,
      label: titleCase(category),
      count: [...targetsMap.values()].reduce((sum, exs) => sum + exs.length, 0),
      targets,
    }
  })
}

// Pinyin matching: 全拼子串 (juanfu, fu) + 首字母前缀 (jf).
// namePinyin/nameInitials are NULL for user-created exercises and any
// library row without a curated Chinese name — those skip pinyin entirely.
const matchesPinyin = (ex: Exercise | null | undefined, q: string): boolean => {
  const py = typeof ex?.namePinyin === "string" ? ex.namePinyin.toLowerCase() : ""
  const ini = typeof ex?.nameInitials === "string" ? ex.nameInitials.toLowerCase() : ""
  if (py && py.includes(q)) return true
  if (ini && ini.startsWith(q)) return true
  return false
}

export const findExercise = (exercises: Exercise[], id: Exercise["id"]): Exercise | undefined => {
  return exercises.find((ex) => ex.id === id)
}

export const searchExercises = (
  exercises: Exercise[] | null | undefined,
  query?: string,
  lang = "en",
): Exercise[] => {
  const language = normalizeLang(lang)
  const q = typeof query === "string" ? query.trim().toLowerCase() : ""
  if (!q) return []
  const useApproximate = language === "en" || language === "es"
  const haystack = (ex: Exercise | null | undefined) => [
    ex?.name,
    ex?.nameZh,
    ex?.nameEs,
    ex?.category ? localizedCategory(ex.category) : null,
    ex?.target ? localizedTarget(ex.target) : null,
    ex?.equipment ? localizedEquipment(ex.equipment) : null,
  ]
  const latinHaystack = (ex: Exercise | null | undefined) => [
    ex?.name,
    ex?.nameEs,
    ex?.category ? localizedCategory(ex.category) : null,
    ex?.target ? localizedTarget(ex.target) : null,
    ex?.equipment ? localizedEquipment(ex.equipment) : null,
  ]

  type Scored = { ex: Exercise; score: number }

  return (exercises || [])
    .map((ex): Scored | null => {
      if (matchesPinyin(ex, q)) return { ex, score: 1 }
      if (haystack(ex).some((h) => typeof h === "string" && h.toLowerCase().includes(q))) {
        return { ex, score: 1 }
      }
      if (!useApproximate) return null

      let best = 0
      for (const text of latinHaystack(ex)) {
        const score = approximateScore(q, text)
        if (score != null && score > best) best = score
      }
      return best > 0 ? { ex, score: best } : null
    })
    .filter((entry): entry is Scored => entry !== null)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      return exerciseName(a.ex, language).localeCompare(exerciseName(b.ex, language), language)
    })
    .map((entry) => entry.ex)
}
