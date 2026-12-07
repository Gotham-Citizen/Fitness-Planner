// React
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

import {
  difficultiesFor,
  filterPool,
  loadTargetFilter,
  saveTargetFilter,
  scopedPoolFor,
  searchScoped,
  sortPool,
  targetsFor,
} from "./plannerFilters"
import type { PlannerCategory, PlannerSelectedScope, PlannerTarget, PlannerTargetFilter } from "./plannerTypes"

// Utils
import { CUSTOM_EQUIPMENT_KEY } from "../../lib/equipmentGroups"
import { localizedCategory, localizedEquipment, localizedTarget, titleCase } from "../../lib/muscles"
import { normalizeLang } from "../../utils/locale"

// Types
import type { Exercise } from "../../types/exercise"

/**
 * Planner filtering: the difficulty sheet, the sub-muscle chip filter (keyed to
 * the current scope and remembered across remounts), the scoped exercise pool
 * and the search/sort lists derived from it.
 */
type PlannerFiltersArgs = {
  exercises: Exercise[] | null
  selectedTarget?: PlannerTarget | null
  selectedCategory?: PlannerCategory | null
  selected?: PlannerSelectedScope | null
  searchQuery: string
  onQueryChange: (value: string) => void
  sortAlpha: boolean
  sortByDifficulty: boolean
}

export const usePlannerFilters = ({
  exercises,
  selectedTarget,
  selectedCategory,
  selected,
  searchQuery,
  onQueryChange,
  sortAlpha,
  sortByDifficulty,
}: PlannerFiltersArgs) => {
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)
  const hasQuery = Boolean(searchQuery?.trim())

  // Difficulty filter (null = show all), picked from the bottom sheet.
  const [difficultyFilter, setDifficultyFilter] = useState<number | null>(null)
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
  const [targetFilterByScope, setTargetFilterByScope] = useState<PlannerTargetFilter>(loadTargetFilter)
  const targetFilter =
    targetFilterByScope && targetFilterByScope.scope === scopeKey ? targetFilterByScope.target : null

  // Keep the chip filter alive across remounts (movement-detail round-trips).
  useEffect(() => {
    saveTargetFilter(targetFilterByScope)
  }, [targetFilterByScope])

  const selectTargetFilter = useCallback(
    (target: string | null) => {
      setTargetFilterByScope(target ? { scope: scopeKey, target } : null)
    },
    [scopeKey],
  )

  // 当前范围下的 exercise 池（target > category > equipment > all）
  const scopedPool = useMemo(
    () => scopedPoolFor(exercises, {
      targetName: selectedTarget?.name,
      categoryName: selectedCategory?.name,
      equipment: selected?.equipment,
    }),
    [exercises, selectedTarget, selectedCategory, selected],
  )

  // Distinct difficulty levels present in the current scope, sorted ascending.
  const availableDifficulties = useMemo(() => difficultiesFor(scopedPool), [scopedPool])

  // Localized difficulty label; falls back to the raw number if the
  // translation key isn't defined yet.
  const difficultyLabel = useCallback(
    (n: number) => t(`library.difficulty.${n}`, { defaultValue: String(n) }),
    [t],
  )

  // 子肌肉筛选 + 难度筛选
  const filteredPool = useMemo(
    () => filterPool(scopedPool, targetFilter, difficultyFilter),
    [scopedPool, targetFilter, difficultyFilter],
  )

  // Sub-muscle chips: distinct targets in the current scope, A to Z by label.
  const poolTargets = useMemo(() => targetsFor(scopedPool, lang), [scopedPool, lang])

  const targetItems = useMemo(
    () => poolTargets
      .filter((tg) => Boolean(tg.label))
      .map((tg) => ({ value: tg.name, label: tg.label })),
    [poolTargets],
  )

  // 在当前范围里搜索
  const scopedResults = useMemo(
    () => searchScoped(scopedPool, searchQuery, lang, sortAlpha, sortByDifficulty, difficultyFilter),
    [scopedPool, searchQuery, lang, sortAlpha, sortByDifficulty, difficultyFilter],
  )

  const sortedPool = useMemo(
    () => sortPool(filteredPool, sortAlpha, sortByDifficulty, lang),
    [filteredPool, sortAlpha, sortByDifficulty, lang],
  )

  const scopeLabel = useMemo(() => {
    if (selectedTarget?.name) return localizedTarget(selectedTarget.name)
    if (selectedCategory?.name) return localizedCategory(selectedCategory.name)
    if (selected?.equipment === CUSTOM_EQUIPMENT_KEY) return t("library.customExercises")
    if (selected?.equipment) return titleCase(localizedEquipment(selected.equipment))
    return t("movement.scopeAll")
  }, [selectedTarget, selectedCategory, selected, t])

  // Chips show on part/equipment pages whose pool spans multiple sub muscles.
  const chipScope = !hasQuery && poolTargets.length > 1 && Boolean(selectedCategory?.name || selected?.equipment)

  const handleToggleDifficulty = useCallback(() => {
    // Active → clicking turns the filter off; inactive → open the picker.
    if (difficultyFilter != null) setDifficultyFilter(null)
    else setDifficultyPickerOpen(true)
  }, [difficultyFilter])

  return {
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
  }
}
