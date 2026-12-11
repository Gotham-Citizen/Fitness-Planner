import type { AppViewProps } from "../../appViewProps"
// Components
import { PlannerPage } from "../../PlannerPage/PlannerPage"

import { toPlanAnswers } from "../../../lib/presets"

export const plannerRenderers = {
  planner: (p: AppViewProps) => (
    <PlannerPage
      activeTab={p.plannerTab}
      onTabChange={p.setPlannerTab}
      banner={p.banner}
      exercises={p.exercises}
      workoutLists={p.workoutLists}
      searchQuery={p.searchQuery}
      selectedTarget={p.selectedTarget}
      selectedCategory={p.selectedCategory}
      autoFocusSearch={p.focusSearchOnNextPlanner}
      onAutoFocusSearchHandled={p.clearFocusOnNextPlanner}
      pendingAddList={p.pendingAddList}
      pendingAddExerciseIds={p.pendingAddExerciseIds}
      pkPick={p.pkPick}
      hierarchy={p.hierarchy}
      selected={p.selected}
      user={p.user}
      authenticated={Boolean(p.user)}
      onOpenAuth={p.goLogin}
      questionnaire={toPlanAnswers(p.user?.questionnaire)}
      recentRows={p.recentRows}
      recentLoading={p.recentLoading}
      onSelectExercise={p.handleSelectExercise}
      onSaveExercise={p.handleCardSave}
      onClearSearch={() => p.setSearchQuery("")}
      onQueryChange={p.handleSearchChange}
      onSelectCategory={p.handleSelectCategory}
      onSelectTarget={p.handleSelectTarget}
      onSelectEquipment={p.handleSelectEquipment}
      onAddPreset={p.handleAddPreset}
      onRequestRecent={() => p.setRecentRequested(true)}
      sortAlpha={p.sortAlpha}
      sortByDifficulty={p.sortByDifficulty}
      onToggleSortAlpha={() => p.setSortAlpha((prev) => !prev)}
    />
  ),
}
