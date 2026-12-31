// React
// Libraries
import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

// Components
import { AllExercisesView, CategoryMovementList, EquipmentMovementList, MovementList, SearchResults } from "../../components/index"
import type { PlannerCategory, PlannerSelectedScope, PlannerTarget } from "./plannerTypes"

// Utils
import { CUSTOM_EQUIPMENT_KEY } from "../../lib/index"

// Types
import type { Exercise } from "../../types/index"

type PlannerMainProps = {
  hasQuery: boolean
  exercises: Exercise[] | null
  searchQuery: string
  scopedResults: Exercise[]
  toolbar: ReactNode
  onSelectExercise: (exercise: Exercise) => void
  onSaveExercise: (exercise: Exercise) => void
  quickAddListId: string | null
  addedIds: Set<Exercise["id"]> | null
  onClearSearch: () => void
  scopeLabel: string
  selectedTarget: PlannerTarget | null
  selectedCategory: PlannerCategory | null
  selected: PlannerSelectedScope | null
  sortedPool: Exercise[]
  pageSort: string
  difficultyFilter: number | null
  targetFilter: string | null
  lang: string
}

// Picks the list that matches the current scope: search results, sub-muscle,
// category, equipment, or the whole catalog.
export const PlannerMain = ({
  hasQuery,
  exercises,
  searchQuery,
  scopedResults,
  toolbar,
  onSelectExercise,
  onSaveExercise,
  quickAddListId,
  addedIds,
  onClearSearch,
  scopeLabel,
  selectedTarget,
  selectedCategory,
  selected,
  sortedPool,
  pageSort,
  difficultyFilter,
  targetFilter,
  lang,
}: PlannerMainProps) => {
  const { t } = useTranslation()

  if (hasQuery && exercises) {
    return (
      <SearchResults
        query={searchQuery}
        results={scopedResults}
        toolbar={toolbar}
        onSelectExercise={onSelectExercise}
        onSaveExercise={onSaveExercise}
        quickAddListId={quickAddListId}
        addedIds={addedIds}
        onClear={onClearSearch}
        scopeLabel={scopeLabel}
      />
    )
  }

  if (selectedTarget) {
    return (
      <MovementList
        target={selectedTarget}
        toolbar={toolbar}
        categoryLabel={selectedTarget.categoryLabel}
        exercises={sortedPool}
        pageParams={{ target: selectedTarget.name, difficulty: difficultyFilter, sort: pageSort, lang, fallbackItems: sortedPool }}
        onSelectExercise={onSelectExercise}
        onSaveExercise={onSaveExercise}
        quickAddListId={quickAddListId}
        addedIds={addedIds}
      />
    )
  }

  if (selectedCategory) {
    return (
      <CategoryMovementList
        category={selectedCategory}
        toolbar={toolbar}
        exercises={sortedPool}
        onSelectExercise={onSelectExercise}
        onSaveExercise={onSaveExercise}
        quickAddListId={quickAddListId}
        addedIds={addedIds}
      />
    )
  }

  if (selected?.equipment) {
    return (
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
          fallbackItems: sortedPool,
        }}
        onSelectExercise={onSelectExercise}
        onSaveExercise={onSaveExercise}
        quickAddListId={quickAddListId}
        addedIds={addedIds}
      />
    )
  }

  if (exercises) {
    return (
      <AllExercisesView
        exercises={sortedPool}
        pageParams={{ target: targetFilter, difficulty: difficultyFilter, sort: pageSort, lang, fallbackItems: sortedPool }}
        toolbar={toolbar}
        onSelectExercise={onSelectExercise}
        onSaveExercise={onSaveExercise}
        quickAddListId={quickAddListId}
        addedIds={addedIds}
      />
    )
  }

  return (
    <section className="loading">
      <span className="spinner" aria-hidden="true"></span> {t("common.loadingExercises")}
    </section>
  )
}
