// React
import { type ReactNode, useCallback, useEffect, useMemo } from "react";

// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import { useScrollMemory } from "../../hooks/index"

// Components
import { ExerciseLibrary, OptionPickerSheet, PlannerTemplate } from "../../components/index"
import { PlannerContent } from "./PlannerContent"
import { PlannerToolbar } from "./PlannerToolbar"
import type {
  PlannerCategory,
  PlannerHierarchy,
  PlannerList,
  PlannerPresetPayload,
  PlannerRecentRows,
  PlannerSelectedScope,
  PlannerTarget,
  PlannerUser,
} from "./plannerTypes"
import { usePlannerFilters } from "./usePlannerFilters"
import type { PlannerTab } from "../useAppUiState"

import { keyVariants } from "../../lib/index"
// Types
import type { PlanAnswers } from "../../lib/presets/index"

import type { Exercise, WorkoutList } from "../../types/index"

// Styles
import "./PlannerPage.css"

export type PlannerPageProps = {
  banner?: ReactNode
  activeTab: PlannerTab
  onTabChange: (tab: PlannerTab) => void
  exercises: Exercise[] | null
  workoutLists?: PlannerList[]
  searchQuery: string
  selectedTarget?: PlannerTarget | null
  selectedCategory?: PlannerCategory | null
  pendingAddList?: PlannerList | null
  pendingAddExerciseIds?: Set<Exercise["id"]> | null
  pkPick?: boolean
  /** Exercise ids already proposed or approved in the PK match being picked. */
  pkPickAddedIds?: string[] | null
  /** Opaque to this page: only the library sidebar reads it. */
  hierarchy?: PlannerHierarchy
  /** Only the equipment scope reaches this page; the rest stays in the shell. */
  selected?: PlannerSelectedScope | null
  recentRows: PlannerRecentRows
  recentLoading?: boolean
  user?: PlannerUser
  authenticated?: boolean
  onOpenAuth?: () => void
  onSelectExercise: (exercise: Exercise) => void
  onSaveExercise: (exercise: Exercise) => void
  onClearSearch: () => void
  onQueryChange: (value: string) => void
  onSelectCategory?: (category?: string | null) => void
  /** The sidebar picks a body part and one of its sub-muscles together. */
  onSelectTarget?: (category: string, target: string) => void
  onSelectEquipment?: (equipment?: string | null) => void
  onRequestRecent?: () => void
  sortAlpha: boolean
  sortByDifficulty: boolean
  onToggleSortAlpha: () => void
  questionnaire?: PlanAnswers | null
  onAddPreset?: (preset: PlannerPresetPayload) => Promise<WorkoutList | null>
  autoFocusSearch?: boolean
  onAutoFocusSearchHandled?: () => void
}

/**
 * Planner page: exercise browser main + library sidebar.
 * Thin composition — data and handlers come from App.
 */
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
  pkPickAddedIds = null,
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
}: PlannerPageProps) => {
  const { t } = useTranslation()

  const hasQuery = Boolean(searchQuery?.trim())

  // PK planning borrows this browser: each card's add button sends that
  // movement to the match, so nothing is accumulated locally.
  const quickAddListId = pkPick ? "pk-pick" : pendingAddList?.id ?? null
  // PK picks mark proposed/approved movements as Added the same way a workout
  // list marks its saved movements. Every id variant goes in so padded and
  // unpadded catalog ids match.
  const pkPickAddedSet = useMemo(() => {
    if (!pkPick || !pkPickAddedIds?.length) return null
    const set = new Set<string | number>()
    for (const id of pkPickAddedIds) {
      for (const key of keyVariants(id)) set.add(key)
    }
    return set as unknown as Set<Exercise["id"]>
  }, [pkPick, pkPickAddedIds])
  const quickAddAddedIds = pkPick ? pkPickAddedSet : pendingAddExerciseIds

  const {
    lang,
    difficultyFilter,
    setDifficultyFilter,
    difficultyPickerOpen,
    setDifficultyPickerOpen,
    targetFilter,
    selectTargetFilter,
    availableDifficulties,
    difficultyLabel,
    targetItems,
    scopedResults,
    sortedPool,
    scopeLabel,
    chipScope,
    handleToggleDifficulty,
  } = usePlannerFilters({
    exercises,
    selectedTarget,
    selectedCategory,
    selected,
    searchQuery,
    onQueryChange,
    sortAlpha,
    sortByDifficulty,
  })

  // Restore the remembered ".app-main" scroll offset (see useScrollMemory).
  useScrollMemory("planner")

  // 从首页搜索跳转过来时，把焦点放回搜索框（等 SearchBar 渲染完）。
  // 由 App 通过 autoFocusSearch 一次性触发，消费后立刻清掉标记，
  // 这样从详情返回（PlannerPage 重挂载）不会再次抢占焦点。
  useEffect(() => {
    if (!autoFocusSearch) return
    if (!exercises) return
    const el = document.querySelector<HTMLInputElement>(".planner-search-input")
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

  // Clear the whole scope (part/target/equipment) back to all exercises.
  const handleClearScope = useCallback(() => {
    onSelectCategory?.(null)
  }, [onSelectCategory])

  const toolbar = (
    <PlannerToolbar
      hasExercises={Boolean(exercises)}
      scopeActive={Boolean(selectedTarget?.name || selectedCategory?.name || selected?.equipment)}
      onClearScope={handleClearScope}
      sortAlpha={sortAlpha}
      onToggleSortAlpha={onToggleSortAlpha}
      difficultyFilter={difficultyFilter}
      difficultyLabel={difficultyLabel}
      onToggleDifficulty={handleToggleDifficulty}
      chipScope={chipScope}
      targetItems={targetItems}
      targetFilter={targetFilter}
      onSelectTargetFilter={selectTargetFilter}
    />
  )

  // Server-side sort/filter for the paginated flat lists (All / target /
  // equipment). Category and search keep using the full in-memory catalog.
  const pageSort = sortByDifficulty ? "difficulty" : sortAlpha ? "alpha" : "default"

  const content = (
    <PlannerContent
      activeTab={activeTab}
      onTabChange={onTabChange}
      exercises={exercises}
      workoutLists={workoutLists}
      questionnaire={questionnaire}
      authenticated={authenticated}
      onOpenAuth={onOpenAuth}
      onAddPreset={onAddPreset}
      onSelectExercise={onSelectExercise}
      onSaveExercise={onSaveExercise}
      searchQuery={searchQuery}
      onQueryChange={onQueryChange}
      onClearSearch={onClearSearch}
      hasQuery={hasQuery}
      toolbar={toolbar}
      scopedResults={scopedResults}
      quickAddListId={quickAddListId}
      addedIds={quickAddAddedIds ?? null}
      scopeLabel={scopeLabel}
      selectedTarget={selectedTarget ?? null}
      selectedCategory={selectedCategory ?? null}
      selected={selected ?? null}
      sortedPool={sortedPool}
      pageSort={pageSort}
      difficultyFilter={difficultyFilter}
      targetFilter={targetFilter}
      lang={lang}
    />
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
