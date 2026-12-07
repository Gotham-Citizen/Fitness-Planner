// React
// Libraries
import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

// Components
import { CrossFade, SwipeSwitch } from "../../components/atoms/index"
import { SearchBar } from "../../components/molecules/index"
import { ProgramsView } from "../../components/organisms/index"
import { PlannerMain } from "./PlannerMain"
import { PlannerModeTabs } from "./PlannerModeTabs"
import type {
  PlannerCategory,
  PlannerList,
  PlannerPresetPayload,
  PlannerSelectedScope,
  PlannerTarget,
} from "./plannerTypes"
import type { PlannerTab } from "../useAppUiState"

import type { PlanAnswers } from "../../lib/presets/index"

// Types
import type { Exercise } from "../../types/exercise"
import type { WorkoutList } from "../../types/workout"

type PlannerContentProps = {
  activeTab: PlannerTab
  onTabChange: (tab: PlannerTab) => void
  exercises: Exercise[] | null
  workoutLists: PlannerList[]
  questionnaire?: PlanAnswers | null
  authenticated: boolean
  onOpenAuth?: () => void
  onAddPreset?: (preset: PlannerPresetPayload) => Promise<WorkoutList | null>
  onSelectExercise: (exercise: Exercise) => void
  onSaveExercise: (exercise: Exercise) => void
  searchQuery: string
  onQueryChange: (value: string) => void
  onClearSearch: () => void
  hasQuery: boolean
  toolbar: ReactNode
  scopedResults: Exercise[]
  quickAddListId: string | null
  addedIds: Set<Exercise["id"]> | null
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

// The exercises/programs switch: mode tabs, search bar and the active list.
export const PlannerContent = ({
  activeTab,
  onTabChange,
  exercises,
  workoutLists,
  questionnaire,
  authenticated,
  onOpenAuth,
  onAddPreset,
  onSelectExercise,
  onSaveExercise,
  searchQuery,
  onQueryChange,
  onClearSearch,
  hasQuery,
  toolbar,
  scopedResults,
  quickAddListId,
  addedIds,
  scopeLabel,
  selectedTarget,
  selectedCategory,
  selected,
  sortedPool,
  pageSort,
  difficultyFilter,
  targetFilter,
  lang,
}: PlannerContentProps) => {
  const { t } = useTranslation()
  const activeIndex = activeTab === "exercises" ? 0 : 1
  const tabAt = (index: number): PlannerTab => (index === 0 ? "exercises" : "programs")

  return (
    <SwipeSwitch
      index={activeIndex}
      count={2}
      onCommit={(next) => onTabChange(tabAt(Number(next)))}
      className="planner-tab-switch"
    >
      <PlannerModeTabs activeTab={activeTab} onTabChange={onTabChange} />
      <CrossFade activeKey={activeTab} className="planner-tab-stack">
        {activeTab === "programs" ? (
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
            <PlannerMain
              hasQuery={hasQuery}
              exercises={exercises}
              searchQuery={searchQuery}
              scopedResults={scopedResults}
              toolbar={toolbar}
              onSelectExercise={onSelectExercise}
              onSaveExercise={onSaveExercise}
              quickAddListId={quickAddListId}
              addedIds={addedIds}
              onClearSearch={onClearSearch}
              scopeLabel={scopeLabel}
              selectedTarget={selectedTarget}
              selectedCategory={selectedCategory}
              selected={selected}
              sortedPool={sortedPool}
              pageSort={pageSort}
              difficultyFilter={difficultyFilter}
              targetFilter={targetFilter}
              lang={lang}
            />
          </>
        )}
      </CrossFade>
    </SwipeSwitch>
  )
}
