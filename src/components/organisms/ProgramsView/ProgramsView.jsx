import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import { useTranslation } from "react-i18next"
import { pinyin } from "pinyin-pro"

import { Button, StaggeredEntry, TabSlide } from "../../atoms/index.js"
import { PresetCard, SearchBar } from "../../molecules/index.js"

import {
  bodyPartName,
  equipmentName,
  focusLabel,
  getPreset,
  goalName,
  POPULAR_PRESET_IDS,
  PRESET_BODY_PARTS,
  presetBodyPart,
  presetDesc,
  presetName,
  PRESETS,
  recommendPresets,
  resolvePreset,
} from "../../../lib/presets/index.js"
import { normalizeLang } from "../../../utils/locale.js"

import "./ProgramsView.css"

const PROGRAM_TABS = [
  { id: "popular", key: "presets.tabPopular" },
  { id: "recommended", key: "presets.tabRecommended" },
  { id: "goals", key: "presets.tabGoals" },
  { id: "bodyparts", key: "presets.tabBody" },
  { id: "cardio", key: "presets.tabCardio" },
]

const GOAL_CHIPS = [
  { id: "build", label: (lang) => goalName("build", lang) },
  { id: "strength", label: (lang) => goalName("strength", lang) },
  { id: "slim", label: (lang) => goalName("slim", lang) },
]

const BODY_PART_CHIPS = () => {
  const parts = PRESET_BODY_PARTS.filter((p) => p.id !== "cardio")
  const full = parts.find((p) => p.id === "full-body")
  const rest = parts.filter((p) => p.id !== "full-body")
  return full ? [...rest, full] : rest
}

const getPinyinFields = (nameZh) => {
  if (!nameZh) return { full: "", initials: "" }
  const full = pinyin(nameZh, { toneType: "none", type: "array", v: true }).join("").toLowerCase()
  const initials = pinyin(nameZh, { pattern: "first", toneType: "none", type: "array", v: true }).join("").toLowerCase()
  return { full, initials }
}

const matchesPinyin = (preset, q) => {
  const nameZh = preset?.name?.zh || ""
  if (!nameZh) return false
  const { full, initials } = getPinyinFields(nameZh)
  if (full && full.includes(q)) return true
  if (initials && initials.startsWith(q)) return true
  return false
}

const programHaystack = (preset, lang) => [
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
  ...(preset.focus || []).map((f) => focusLabel(f, lang)),
].join(" ").toLowerCase()

const sectionsCache = new WeakMap()

const buildProgramSections = (exercises, lang) => {
  const resolved = new Map()
  const resolveAll = (list) => list.map((preset) => {
    const hit = resolved.get(preset.id)
    if (hit) return hit
    const next = resolvePreset(preset, exercises || [], lang)
    resolved.set(preset.id, next)
    return next
  })
  return {
    popular: resolveAll(POPULAR_PRESET_IDS.map(getPreset).filter(Boolean)),
    recommended: resolveAll([]),
  }
}

const readProgramSectionsCache = (exercises, lang) => {
  if (!exercises) return undefined
  return sectionsCache.get(exercises)?.get(lang)
}

const getProgramSections = (exercises, lang) => {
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

export const ProgramsView = ({
  exercises,
  questionnaire,
  workoutLists = [],
  authenticated = false,
  onOpenAuth,
  onAddPreset,
  onOpenExercise,
}) => {
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)
  const [query, setQuery] = useState("")
  const [addingId, setAddingId] = useState(null)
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
  const isPresetAdded = (preset) =>
    ["en", "zh", "es"].some((locale) => addedNames.has(presetName(preset, locale).trim().toLowerCase()))

  const cachedSections = useMemo(
    () => readProgramSectionsCache(exercises, lang),
    [exercises, lang],
  )
  const [builtSections, setBuiltSections] = useState(null)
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
    () => (sections?.popular || POPULAR_PRESET_IDS.map(getPreset).filter(Boolean).map((p) => resolvePreset(p, exercises || [], lang))),
    [sections, exercises, lang],
  )

  const handleAdd = async (preset) => {
    setAddingId(preset.id)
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

  const bodyPartChips = BODY_PART_CHIPS()

  // --- indicator measurement ---
  const tabsRef = useRef([])
  const trackRef = useRef(null)
  const indicatorRef = useRef(null)
  const measureIndicator = useCallback(() => {
    const btn = tabsRef.current[PROGRAM_TABS.findIndex((t) => t.id === activeTab)]
    if (!btn || !indicatorRef.current) return
    // offsetLeft/offsetWidth share the indicator's own origin (the tab strip's
    // padding box). Rect deltas also included the strip's 1px border, which
    // nudged the pill off its tab. Round so the border lands on whole pixels.
    indicatorRef.current.style.left = `${Math.round(btn.offsetLeft)}px`
    indicatorRef.current.style.width = `${Math.round(btn.offsetWidth)}px`
  }, [activeTab])
  useLayoutEffect(() => {
    measureIndicator()
    const track = trackRef.current
    if (!track || typeof ResizeObserver === "undefined") return undefined
    // Switching tabs swaps the panel, which can add or remove the page's
    // vertical scrollbar and so resize the tab strip after this render. Watch
    // the strip and the tabs themselves so the pill always matches its tab.
    const observer = new ResizeObserver(() => measureIndicator())
    observer.observe(track)
    tabsRef.current.forEach((btn) => {
      if (btn) observer.observe(btn)
    })
    return () => observer.disconnect()
  }, [activeTab, measureIndicator])

  const renderCardList = (list) => (
    <div className="programs-row">
      {list.map((preset, i) => (
        <StaggeredEntry as="div" key={preset.id} index={Math.min(i, 6)} className="programs-card-entry">
          <PresetCard
            preset={preset}
            adding={addingId === preset.id}
            isAdded={isPresetAdded(preset)}
            onAdd={handleAdd}
            onOpenExercise={onOpenExercise}
          />
        </StaggeredEntry>
      ))}
    </div>
  )

  const resultsGrid = hasQuery ? (
    <section className="programs-results">
      <h3 className="programs-results-title">
        {t("presets.resultsCount", { count: results.length })}
      </h3>
      {results.length === 0 ? (
        <p className="programs-empty">{t("presets.searchEmpty", { query })}</p>
      ) : (
        <div className="programs-results-grid">
          {results.map((preset) => (
            <PresetCard
              key={preset.id}
              preset={preset}
              adding={addingId === preset.id}
              isAdded={isPresetAdded(preset)}
              onAdd={handleAdd}
              onOpenExercise={onOpenExercise}
            />
          ))}
        </div>
      )}
    </section>
  ) : null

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
          <div className="programs-tabs" role="tablist" aria-label={t("presets.tabsAria")}>
            {/* The track scrolls with the strip; the indicator lives inside it
                so it travels with the tabs instead of pinning to the strip. */}
            <div className="programs-tabs-track" ref={trackRef}>
              <span ref={indicatorRef} className="programs-tabs-indicator" aria-hidden="true" />
              {PROGRAM_TABS.map((tb, i) => (
                <button
                  key={tb.id}
                  ref={(el) => { tabsRef.current[i] = el }}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tb.id}
                  className={`programs-tab ${activeTab === tb.id ? "is-selected" : ""}`}
                  onClick={() => setActiveTab(tb.id)}
                >
                  <span className="programs-tab-label">{t(tb.key)}</span>
                </button>
              ))}
            </div>
          </div>

          {(activeTab === "goals" || activeTab === "bodyparts") && (
            <div className="programs-chips">
              {(activeTab === "goals" ? GOAL_CHIPS : bodyPartChips).map((chip) => {
                const id = typeof chip === "string" ? chip : chip.id
                const label = typeof chip === "string"
                  ? bodyPartName(chip, lang)
                  : typeof chip.label === "function"
                    ? chip.label(lang)
                    : (chip.label ?? bodyPartName(chip.id, lang))
                if (!label) return null
                const selected = activeTab === "goals" ? goalChip === id : bodyPartChip === id
                const onClick = () => {
                  if (activeTab === "goals") setGoalChip(id)
                  else setBodyPartChip(id)
                }
                return (
                  <button
                    key={id}
                    type="button"
                    className="target-chip"
                    aria-pressed={selected}
                    onClick={onClick}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )}

          <TabSlide activeKey={contentKey} activeIndex={PROGRAM_TABS.findIndex((t) => t.id === activeTab)} className="programs-tab-slide">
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
                renderCardList(contentPresets)
              )}
            </div>
          </TabSlide>
        </>
      )}

      {resultsGrid}
    </section>
  )
}