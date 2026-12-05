import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { useTranslation } from "react-i18next"

import { useScrollMemory } from "../../hooks/index.js"

import { JellyRadio, SegSelection, SwipeSwitch, TabSlide } from "../../components/atoms/index.js"
import { OptionPickerSheet, SearchBar } from "../../components/molecules/index.js"
import { AllExercisesView, CategoryMovementList, EquipmentMovementList, ExerciseLibrary, MovementList, ProgramsView, SearchResults } from "../../components/organisms/index.js"
import { PlannerTemplate } from "../../components/templates/index.js"

import { canonicalEquipment, CUSTOM_EQUIPMENT_KEY, isCustomExercise } from "../../lib/equipmentGroups.js"
import { alphaCompare, localizedCategory, localizedEquipment, localizedTarget, searchExercises, titleCase } from "../../lib/muscles.js"
import { normalizeLang } from "../../utils/locale.js"

import "./PlannerPage.css"

/**
 * Planner page: exercise browser main + library sidebar.
 * Thin composition — data and handlers come from App.
 */

// Sub-muscle chip filter persists across movement-detail round-trips
// (the planner unmounts, which would otherwise reset it). Stored as
// { scope, target } so a stale value for another scope derives to null.
const TARGET_FILTER_KEY = "planner-target-filter"

const loadTargetFilter = () => {
  try {
    const raw = sessionStorage.getItem(TARGET_FILTER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed.scope !== "string" || typeof parsed.target !== "string") return null
    return { scope: parsed.scope, target: parsed.target }
  } catch {
    return null
  }
}

export const PlannerPage = ({
  banner,
  activeTab,
  onTabChange,
  exercises,
  workoutLists = [],
  searchQuery,
  selectedTarget,
  selectedCategory,
  pendingAddList,
  pendingAddExerciseIds,
  pkPick = false,
  hierarchy,
  selected,
  recentRows,
  recentLoading,
  user,
  authenticated = false,
  onOpenAuth,
  onSelectExercise,
  onSaveExercise,
  onClearSearch,
  onQueryChange,
  onSelectCategory,
  onSelectTarget,
  onSelectEquipment,
  onRequestRecent,
  sortAlpha,
  sortByDifficulty,
  onToggleSortAlpha,
  questionnaire,
  onAddPreset,
  autoFocusSearch = false,             
  onAutoFocusSearchHandled,
}) => {
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)

  const hasQuery = Boolean(searchQuery?.trim())

  // PK planning borrows this browser: each card's add button sends that
  // movement to the match, so nothing is accumulated locally.
  const quickAddListId = pkPick ? "pk-pick" : pendingAddList?.id ?? null
  const quickAddAddedIds = pkPick ? null : pendingAddExerciseIds

  // Planner tabs ("exercises" / "programs") are owned by App so other pages
  // can open the Programs tab directly.

  // Difficulty filter (null = show all), picked from the bottom sheet.
  const [difficultyFilter, setDifficultyFilter] = useState(null)
  const [difficultyPickerOpen, setDifficultyPickerOpen] = useState(false)

  const scopeKey =
    selectedTarget?.name || selectedCategory?.name || selected?.equipment || ""

  // 跟踪上一次的 scope，避免首次挂载 / 重挂载时误清空搜索。
  // 只有用户主动切换范围（点分类、点器械）才清空。
  const prevScopeKeyRef = useRef(scopeKey)
  useEffect(() => {
    if (prevScopeKeyRef.current === scopeKey) return
    prevScopeKeyRef.current = scopeKey
    if (searchQuery?.trim()) onQueryChange("")
    setDifficultyFilter(null)  
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey])

  // Sub-muscle chip filter, keyed to the current scope: switching scope
  // (part/target/equipment) derives the filter back to null.
  const [targetFilterByScope, setTargetFilterByScope] = useState(loadTargetFilter)
  const targetFilter = targetFilterByScope?.scope === scopeKey ? targetFilterByScope.target : null

  // Keep the chip filter alive across remounts (movement-detail round-trips).
  useEffect(() => {
    try {
      sessionStorage.setItem(TARGET_FILTER_KEY, JSON.stringify(targetFilterByScope))
    } catch {
      // ignore (storage unavailable)
    }
  }, [targetFilterByScope])

  const selectTargetFilter = useCallback(
    (target) => {
      setTargetFilterByScope(target ? { scope: scopeKey, target } : null)
    },
    [scopeKey],
  )

  // Restore the remembered ".app-main" scroll offset (see useScrollMemory).
  useScrollMemory("planner")

    // 从首页搜索跳转过来时，把焦点放回搜索框（等 SearchBar 渲染完）。
  // 由 App 通过 autoFocusSearch 一次性触发，消费后立刻清掉标记，
  // 这样从详情返回（PlannerPage 重挂载）不会再次抢占焦点。
  useEffect(() => {
    if (!autoFocusSearch) return
    if (!exercises) return
    const el = document.querySelector(".planner-search-input")
    if (!el) return
    el.focus()
    const len = el.value?.length ?? 0
    try {
      el.setSelectionRange(len, len)
    } catch {
      // 某些浏览器/输入类型不支持，忽略
    }
    onAutoFocusSearchHandled?.()
  }, [autoFocusSearch, exercises, onAutoFocusSearchHandled])

  // 当前范围下的 exercise 池（target > category > equipment > all）
  const scopedPool = useMemo(() => {
    if (!exercises) return []
    if (selectedTarget?.name) return exercises.filter((ex) => ex.target === selectedTarget.name)
    if (selectedCategory?.name) return exercises.filter((ex) => ex.category === selectedCategory.name)
    if (selected?.equipment === CUSTOM_EQUIPMENT_KEY) return exercises.filter(isCustomExercise)
    if (selected?.equipment) return exercises.filter((ex) => canonicalEquipment(ex.equipment) === selected.equipment)
    return exercises
  }, [exercises, selectedTarget, selectedCategory, selected])

  // Distinct difficulty levels present in the current scope, sorted ascending.
  const availableDifficulties = useMemo(() => {
    if (!scopedPool) return []
    const set = new Set()
    for (const ex of scopedPool) set.add(ex.difficulty ?? 1)
    return Array.from(set).sort((a, b) => a - b)
  }, [scopedPool])

  // Localized difficulty label; falls back to the raw number if the
  // translation key isn't defined yet.
  const difficultyLabel = useCallback(
    (n) => t(`library.difficulty.${n}`, { defaultValue: String(n) }),
    [t],
  )

  // 子肌肉筛选：chip 选中时只保留该 target 的动作
  const filteredPool = useMemo(() => {
    let pool = targetFilter
      ? scopedPool.filter((ex) => ex.target === targetFilter)
      : scopedPool
    if (difficultyFilter != null) {
      pool = pool.filter((ex) => (ex.difficulty ?? 1) === difficultyFilter)
    }
    return pool
  }, [scopedPool, targetFilter, difficultyFilter])

  // Sub-muscle chips: distinct targets in the current scope, A to Z by label.
  const poolTargets = useMemo(() => {
    const seen = new Set()
    const names = []
    for (const ex of scopedPool || []) {
      if (!seen.has(ex.target)) {
        seen.add(ex.target)
        names.push(ex.target)
      }
    }
    return names
      .map((name) => ({ name, label: localizedTarget(name) }))
      .sort((a, b) => a.label.localeCompare(b.label, normalizeLang(lang)))
  }, [scopedPool, lang])

  const targetItems = useMemo(
    () => poolTargets
      .filter((tg) => Boolean(tg.label))
      .map((tg) => ({ value: tg.name, label: tg.label })),
    [poolTargets],
  )

  // 在当前范围里搜索
  const scopedResults = useMemo(() => {
  const q = searchQuery?.trim()
  if (!q) return []
  let results = searchExercises(scopedPool, q, lang)

  // NEW — filter by difficulty before sorting
  if (difficultyFilter != null) {
    results = results.filter((ex) => (ex.difficulty ?? 1) === difficultyFilter)
  }

  if (sortAlpha && !sortByDifficulty) {
    results = results.slice().sort((a, b) => alphaCompare(a, b, lang))
  } else if (sortByDifficulty) {
    results = results.slice().sort((a, b) => {
      const diffA = a.difficulty ?? 1
      const diffB = b.difficulty ?? 1
      if (diffA !== diffB) return diffA - diffB
      return alphaCompare(a, b, lang)
    })
  }
  return results
}, [scopedPool, searchQuery, lang, sortAlpha, sortByDifficulty, difficultyFilter])

  // Alphabetical or difficulty sort helper
  const sortedPool = useMemo(() => {
    if (!filteredPool) return []
    if (!sortAlpha && !sortByDifficulty) return filteredPool
    const sorted = [...filteredPool]
    if (sortByDifficulty) {
      sorted.sort((a, b) => {
        const diffA = a.difficulty ?? 1
        const diffB = b.difficulty ?? 1
        if (diffA !== diffB) return diffA - diffB
        return alphaCompare(a, b, lang)
      })
    } else {
      sorted.sort((a, b) => alphaCompare(a, b, lang))
    }
    return sorted
  }, [filteredPool, sortAlpha, sortByDifficulty, lang])

  const scopeLabel = useMemo(() => {
    if (selectedTarget?.name) return localizedTarget(selectedTarget.name)
    if (selectedCategory?.name) return localizedCategory(selectedCategory.name)
    if (selected?.equipment === CUSTOM_EQUIPMENT_KEY) return t("library.customExercises")
    if (selected?.equipment) return titleCase(localizedEquipment(selected.equipment))
    return t("movement.scopeAll")
  }, [selectedTarget, selectedCategory, selected, t])

  // Chips show on part/equipment pages whose pool spans multiple sub muscles.
  const chipScope = !hasQuery && poolTargets.length > 1 && Boolean(selectedCategory?.name || selected?.equipment)

  // Clear the whole scope (part/target/equipment) back to all exercises.
  const handleClearScope = useCallback(() => {
    onSelectCategory?.(null)
  }, [onSelectCategory])

  // Toolbar rendered below the view header: clear-scope, sort toggles,
  // sub-muscle chips.
  const toolbar = useMemo(() => {
    if (!exercises) return null
    const scopeActive = Boolean(selectedTarget?.name || selectedCategory?.name || selected?.equipment)
    return (
      <div className="sort-toggles list-toolbar">
        {scopeActive && (
          <button type="button" className="clear-scope-toggle" onClick={handleClearScope}>
            ✕ {t("movement.clearScope")}
          </button>
        )}
        <button
          className="sort-alpha-toggle"
          onClick={onToggleSortAlpha}
          aria-pressed={sortAlpha}
          title={sortAlpha ? t("library.sortAlphaOff") : t("library.sortAlphaOn")}
        >
          {sortAlpha ? t("library.sortAlphaOff") : t("library.sortAlphaOn")}
        </button>
        <button
          type="button"
          className={`sort-difficulty-toggle${difficultyFilter != null ? " is-active" : ""}`}
          onClick={() => {
            if (difficultyFilter != null) {
              // Active → clicking turns the filter off; list shows all levels again.
              setDifficultyFilter(null)
            } else {
              // Inactive → open the picker.
              setDifficultyPickerOpen(true)
            }
          }}
          aria-pressed={difficultyFilter != null}
          aria-haspopup={difficultyFilter != null ? undefined : "dialog"}
          title={
            difficultyFilter != null
              ? t("library.clearDifficultyFilter")   // "Clear difficulty" / "清除难度"
              : t("library.filterDifficulty")
          }
        >
          {difficultyFilter != null
            ? difficultyLabel(difficultyFilter)
            : t("library.filterDifficulty")}
        </button>
        {chipScope && targetItems.length > 0 && (
          <JellyRadio
            ariaLabel={t("library.filterTarget", { defaultValue: "Muscle group" })}
            items={targetItems}
            value={targetFilter}
            onChange={(next) => selectTargetFilter(next)}
            allowDeselect
            size="lg"
          />
        )}
      </div>
    )
  }, [
    exercises,
    selectedTarget,
    selectedCategory,
    selected,
    handleClearScope,
    onToggleSortAlpha,
    difficultyFilter,             // ← NEW
    difficultyLabel,
    sortAlpha,
    chipScope,
    targetItems,
    targetFilter,
    selectTargetFilter,
    t,
  ])

  // Server-side sort/filter for the paginated flat lists (All / target /
  // equipment). Category and search keep using the full in-memory catalog.
  const pageSort = sortByDifficulty ? "difficulty" : sortAlpha ? "alpha" : "default"

  let main
  if (hasQuery && exercises) {
    main = (
      <SearchResults
        query={searchQuery}
        results={scopedResults}
        toolbar={toolbar}
        onSelectExercise={onSelectExercise}
        onSaveExercise={onSaveExercise}
        quickAddListId={quickAddListId}
        addedIds={quickAddAddedIds}
        onClear={onClearSearch}
        scopeLabel={scopeLabel}
      />
    )
  } else if (selectedTarget) {
    main = (
      <MovementList
        target={selectedTarget}
        toolbar={toolbar}
        categoryLabel={selectedTarget.categoryLabel}
        exercises={sortedPool}
        pageParams={{ target: selectedTarget.name, difficulty: difficultyFilter, sort: pageSort, lang }}
        onSelectExercise={onSelectExercise}
        onSaveExercise={onSaveExercise}
        quickAddListId={quickAddListId}
        addedIds={quickAddAddedIds}
      />
    )
  } else if (selectedCategory) {
    main = (
      <CategoryMovementList
        category={selectedCategory}
        toolbar={toolbar}
        exercises={sortedPool}
        onSelectExercise={onSelectExercise}
        onSaveExercise={onSaveExercise}
        quickAddListId={quickAddListId}
        addedIds={quickAddAddedIds}
      />
    )
  } else if (selected?.equipment) {
    main = (
      <EquipmentMovementList
        equipment={selected.equipment}
        toolbar={toolbar}
        exercises={sortedPool}
        pageParams={{
          equipment: selected.equipment,
          custom: selected.equipment === CUSTOM_EQUIPMENT_KEY,
          target: targetFilter,
          difficulty: difficultyFilter,
          sort: pageSort,
          lang,
        }}
        onSelectExercise={onSelectExercise}
        onSaveExercise={onSaveExercise}
        quickAddListId={quickAddListId}
        addedIds={quickAddAddedIds}
      />
    )
  } else if (exercises) {
    main = (
      <AllExercisesView
        exercises={sortedPool}
        pageParams={{ target: targetFilter, difficulty: difficultyFilter, sort: pageSort, lang }}
        toolbar={toolbar}
        onSelectExercise={onSelectExercise}
        onSaveExercise={onSaveExercise}
        quickAddListId={quickAddListId}
        addedIds={quickAddAddedIds}
      />
    )
  } else {
    main = (
      <section className="loading">
        <span className="spinner" aria-hidden="true"></span> {t("common.loadingExercises")}
      </section>
    )
  }

  // Planner mode tabs (openGym-style segmented control). `--n` = segment
  // count, `--i` = active index; `.seg-sel` slides under the active button.
  const activeIndex = activeTab === "exercises" ? 0 : 1

  const tabbar = (
    <div
      className="seg plan-views planner-mode-tabs"
      role="tablist"
      aria-label={t("planner.tabsAria")}
      style={{ "--n": 2, "--i": activeIndex }}
    >
      <SegSelection index={activeIndex} count={2} />
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "exercises"}
        data-swipe-label=""
        style={{ "--d": -activeIndex }}
        className={activeTab === "exercises" ? "on" : ""}
        onClick={() => onTabChange("exercises")}
      >
        <span>{t("planner.tabExercises")}</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "programs"}
        data-swipe-label=""
        style={{ "--d": 1 - activeIndex }}
        className={activeTab === "programs" ? "on" : ""}
        onClick={() => onTabChange("programs")}
      >
        <span>{t("planner.tabPrograms")}</span>
      </button>
    </div>
  )

  const renderTabPanel = (tab) => (
    tab === "programs" ? (
      <ProgramsView
        exercises={exercises}
        questionnaire={questionnaire}
        workoutLists={workoutLists}
        authenticated={authenticated}
        onOpenAuth={onOpenAuth}
        onAddPreset={onAddPreset}
        onOpenExercise={onSelectExercise}
      />
    ) : (
      <>
        {exercises && (
          <SearchBar
            value={searchQuery}
            onChange={onQueryChange}
            placeholder={t("movement.searchPh")}
            ariaLabel={t("movement.searchLabel")}
            onClear={onClearSearch}
            clearLabel={t("movement.clear")}
            showClear={hasQuery}
            barClassName="search-results-bar"
          />
        )}
        {main}
      </>
    )
  )

  const content = (
    <SwipeSwitch
      index={activeIndex}
      count={2}
      onCommit={(next) => onTabChange(next === 0 ? "exercises" : "programs")}
      className="planner-tab-switch"
    >
      {tabbar}
      <TabSlide activeKey={activeTab} activeIndex={activeIndex} className="planner-tab-stack">
        {renderTabPanel(activeTab)}
      </TabSlide>
    </SwipeSwitch>
  )

  // Programs tab renders full width — the exercise library sidebar is
  // exercises-only and would leave a dead column next to the carousels.
  const sidebar = activeTab !== "programs" && exercises ? (
    <ExerciseLibrary
      hierarchy={hierarchy}
      exercises={exercises}
      selectedCategory={selected?.category || null}
      selectedTarget={selected?.target || null}
      onSelectCategory={onSelectCategory}
      onSelectTarget={onSelectTarget}
      onSelectEquipment={onSelectEquipment}
      recentTouched={recentRows.touched}
      recentUnexplored={recentRows.unexplored}
      recentLoading={recentLoading}
      onRequestRecent={onRequestRecent}
      sortByAlpha={sortAlpha}
      sortByDifficulty={sortByDifficulty}
      showMuscleBubbles={user?.showMuscleBubbles ?? 1}
    />
  ) : null

  return (
    <>
      <PlannerTemplate banner={banner} pageTitle={t("library.title")} main={content} sidebar={sidebar} />

      {difficultyPickerOpen && (
        <OptionPickerSheet
          title={t("library.filterDifficulty")}
          options={availableDifficulties.map((d) => ({
            value: d,
            label: difficultyLabel(d),
          }))}
          value={difficultyFilter}
          onPick={(v) => setDifficultyFilter(v)}
          onClose={() => setDifficultyPickerOpen(false)}
        />
      )}
    </>
  )
}