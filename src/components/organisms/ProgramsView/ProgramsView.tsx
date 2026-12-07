// React
import { useEffect, useMemo, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, TabSlide } from "../../atoms/index"
import { SearchBar } from "../../molecules/index"
import { ProgramsCardList, ProgramsResults } from "./ProgramsCards"
import { matchesPinyin, PROGRAM_TABS, programHaystack } from "./programsSearch"
import { getProgramSections, readProgramSectionsCache } from "./programsSections"
import { ProgramsTabs } from "./ProgramsTabs"

import type { PlanAnswers, Preset, ResolvedPreset } from "../../../lib/presets/index"
import {
  getPreset,
  POPULAR_PRESET_IDS,
  presetBodyPart,
  presetName,
  PRESETS,
  recommendPresets,
  resolvePreset,
} from "../../../lib/presets/index"
import { normalizeLang } from "../../../utils/locale"

// Utils
import type { Exercise } from "../../../types/exercise"

// Styles
import "./ProgramsView.css"

export const ProgramsView = ({
  exercises,
  questionnaire,
  workoutLists = [],
  authenticated = false,
  onOpenAuth,
  onAddPreset,
  onOpenExercise,
}: {
  exercises?: Exercise[] | null
  questionnaire?: PlanAnswers | null
  authenticated?: boolean
  onOpenAuth?: () => void
  /** Only the name is read: presets are matched to lists by title. */
  workoutLists?: { name?: string | null }[]
  onAddPreset?: (preset: Preset) => unknown
  onOpenExercise?: (exercise: Exercise) => void
}) => {
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)
  const [query, setQuery] = useState("")
  const [addingId, setAddingId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState("popular")
  const [goalChip, setGoalChip] = useState("build")
  const [bodyPartChip, setBodyPartChip] = useState("chest")

  const addedNames = useMemo(
    () => new Set(
      (workoutLists || [])
        .map((list) => String(list?.name ?? "").trim().toLowerCase())
        .filter(Boolean),
    ),
    [workoutLists],
  )
  const isPresetAdded = (preset: ResolvedPreset) =>
    ["en", "zh", "es"].some((locale) => addedNames.has(presetName(preset, locale).trim().toLowerCase()))

  const cachedSections = useMemo(
    () => readProgramSectionsCache(exercises, lang),
    [exercises, lang],
  )
  const [builtSections, setBuiltSections] = useState<{
    exercises: unknown
    lang: string
    data: ReturnType<typeof getProgramSections>
  } | null>(null)
  useEffect(() => {
    if (cachedSections) return undefined
    const frame = window.requestAnimationFrame(() => {
      setBuiltSections({ exercises, lang, data: getProgramSections(exercises, lang) })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [cachedSections, exercises, lang])

  const builtIsCurrent = builtSections
    && builtSections.exercises === exercises
    && builtSections.lang === lang
  const sections = cachedSections || (builtIsCurrent ? builtSections.data : null)

  const recommended = useMemo(
    () => recommendPresets(questionnaire).map((preset) => resolvePreset(preset, exercises || [], lang)),
    [exercises, lang, questionnaire],
  )

  const popular = useMemo(
    () => (sections?.popular || POPULAR_PRESET_IDS
      .map((id) => getPreset(id))
      .filter((p): p is Preset => p !== null)
      .map((p) => resolvePreset(p, exercises || [], lang))),
    [sections, exercises, lang],
  )

  const handleAdd = async (resolved: ResolvedPreset) => {
    // Cards carry resolved presets; the app adds from the raw definition.
    const preset = getPreset(resolved.id)
    if (!preset) return undefined
    setAddingId(resolved.id)
    try {
      return await onAddPreset?.(preset)
    } finally {
      setAddingId(null)
    }
  }

  const hasQuery = Boolean(query.trim())

  const results = useMemo(
    () => hasQuery
      ? PRESETS
        .filter((p) => {
          const q = query.trim().toLowerCase()
          return programHaystack(p, lang).includes(q) || matchesPinyin(p, q)
        })
        .map((preset) => resolvePreset(preset, exercises || [], lang))
      : [],
    [exercises, hasQuery, query, lang],
  )

  // Content presets for current tab/chip
  const contentPresets = useMemo(() => {
    if (hasQuery) return []
    if (activeTab === "popular") return popular
    if (activeTab === "recommended") return recommended
    if (activeTab === "goals") {
      return PRESETS.filter((p) => p.goal === goalChip).map((p) => resolvePreset(p, exercises || [], lang))
    }
    if (activeTab === "bodyparts") {
      return PRESETS
        .filter((p) => presetBodyPart(p) === bodyPartChip)
        .map((p) => resolvePreset(p, exercises || [], lang))
    }
    if (activeTab === "cardio") {
      return PRESETS.filter((p) => presetBodyPart(p) === "cardio").map((p) => resolvePreset(p, exercises || [], lang))
    }
    return []
  }, [activeTab, goalChip, bodyPartChip, popular, recommended, exercises, lang, hasQuery])

  const contentKey = `${activeTab}-${activeTab === "goals" ? goalChip : activeTab === "bodyparts" ? bodyPartChip : ""}`

  return (
    <section className="programs-view">
      <SearchBar
        value={query}
        onChange={setQuery}
        placeholder={t("presets.searchPh")}
        ariaLabel={t("presets.searchAria")}
        onClear={() => setQuery("")}
        clearLabel={t("movement.clear")}
        showClear={hasQuery}
        barClassName="programs-search-bar"
      />

      {!hasQuery && (
        <>
          <ProgramsTabs
            activeTab={activeTab}
            onTabChange={setActiveTab}
            goalChip={goalChip}
            bodyPartChip={bodyPartChip}
            onPickGoal={setGoalChip}
            onPickBodyPart={setBodyPartChip}
            lang={lang}
          />

          <TabSlide activeKey={contentKey} activeIndex={PROGRAM_TABS.findIndex((tab) => tab.id === activeTab)} className="programs-tab-slide">
            <div className="programs-tab-panel">
              {contentPresets.length === 0 ? (
                activeTab === "recommended" ? (
                  <div className="programs-recommend-empty">
                    <span className="programs-recommend-empty-mark" aria-hidden="true">✨</span>
                    <h4 className="programs-recommend-empty-title">
                      {t("presets.recommendEmptyTitle")}
                    </h4>
                    <p className="programs-recommend-empty-body">
                      {authenticated
                        ? t("presets.recommendEmptySignedIn")
                        : t("presets.recommendEmptyGuest")}
                    </p>
                    {!authenticated && (
                      <Button className="programs-recommend-empty-cta" onClick={onOpenAuth}>
                        {t("presets.recommendEmptyCta")}
                      </Button>
                    )}
                  </div>
                ) : (
                  <p className="programs-empty">{t("presets.searchEmpty", { query: "" })}</p>
                )
              ) : (
                <ProgramsCardList
                  list={contentPresets}
                  addingId={addingId}
                  isPresetAdded={isPresetAdded}
                  onAdd={handleAdd}
                  onOpenExercise={onOpenExercise}
                />
              )}
            </div>
          </TabSlide>
        </>
      )}

      {hasQuery && (
        <ProgramsResults
          results={results}
          query={query}
          addingId={addingId}
          isPresetAdded={isPresetAdded}
          onAdd={handleAdd}
          onOpenExercise={onOpenExercise}
        />
      )}
    </section>
  )
}
