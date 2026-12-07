// Components
import { AuthTemplate } from "../../../components/index"
import type { AppViewProps } from "../../appViewProps"
import { BalancePage } from "../../BalancePage/BalancePage"
import { HomePage } from "../../HomePage/HomePage"
import { JournalPage } from "../../JournalPage/JournalPage"
import { PersonalRecordsPage } from "../../PersonalRecordsPage/PersonalRecordsPage"
import { StreakPage } from "../../StreakPage/StreakPage"
import { WorkoutsPage } from "../../WorkoutsPage/WorkoutsPage"

// Utils
import { profileBodyweightKg } from "../../../lib/bodyweight"

export const workoutRenderers = {
  workouts: (p: AppViewProps) => (
    <WorkoutsPage
      banner={p.banner}
      workoutLists={p.workoutLists}
      recovery={p.recovery}
      recoveryLoading={p.recoveryLoading}
      startingSession={p.startingSession}
      onOpenExercise={p.handleOpenFromWorkout}
      onCreateList={p.handleCreateList}
      onRenameList={p.handleRenameList}
      onEditWorkout={p.handleEditWorkout}
      onAddExercises={p.handleEditAddExercise}
      onStartSession={p.handleStartSession}
      onHistory={p.handleShowHistory}
      onSelectMuscle={p.handleSelectMuscle}
      showGoalsPrompt={p.authenticated && !p.user?.questionnaire}
      onOpenQuestionnaire={() => {
        p.setQuestionnaireReturnView("workouts")
        p.setSelectedExercise(null)
        p.setView("questionnaire")
      }}
      onOpenPresets={() => {
        p.setPlannerTab("programs")
        p.setView("planner")
        p.setSelectedExercise(null)
      }}
    />
  ),
  journal: (p: AppViewProps) => (
    <JournalPage
      banner={p.banner}
      sessions={p.journalSessions}
      exerciseTotal={p.exerciseTotal}
      workoutLists={p.workoutLists}
      exercises={p.exercises || []}
      filterListId={p.journalFilterListId}
      onFilterChange={p.setJournalFilterListId}
      selectedDateKey={p.journalDateKey}
      onSelectDate={p.setJournalDateKey}
      onOpenSession={p.handleOpenJournalSession}
      onOpenHistory={p.handleShowAllHistory}
      onOpenPersonalRecords={p.handleOpenPersonalRecords}
      onOpenStreak={p.handleOpenStreak}
      loading={p.journalLoading}
      weighIns={p.weighIns}
      weightUnit={p.user?.bodyweightUnit || "kg"}
      user={p.user}
      weighInsLoading={p.weighIns === null}
      savingWeighIn={p.savingWeighIn}
      effortScale={p.user?.effortScale || "rir"}
      onLogWeighIn={p.handleLogWeighIn}
      onDeleteWeighIn={p.handleDeleteWeighIn}
      onSetGoal={p.handleSetTargetWeight}
    />
  ),
  "personal-records": (p: AppViewProps) => (
    <AuthTemplate banner={p.banner} pageTitle={p.t("journal.personalRecords")}>
      <PersonalRecordsPage
        sessions={p.allSessions}
        exercises={p.exercises || []}
        gender={p.user?.gender ?? null}
        weightUnit={p.user?.bodyweightUnit || "kg"}
        onOpenSession={p.handleOpenPersonalRecordsSession}
        onBack={() => p.setView("journal")}
      />
    </AuthTemplate>
  ),
  streak: (p: AppViewProps) => (
    <AuthTemplate banner={p.banner} pageTitle={p.t("journal.streakPageTitle")}>
      <StreakPage
        weeks={p.streakSnapshot.weeks}
        totalDays={p.streakSnapshot.totalDays}
        mode={p.streakReturnView === "journal" ? "view" : "finish"}
        onDone={p.handleDoneStreak}
      />
    </AuthTemplate>
  ),
  balance: (p: AppViewProps) => (
    <BalancePage
      banner={p.banner}
      mode={p.view === "structural-balance" ? "structural" : "balance"}
      sessions={p.allSessions}
      exercises={p.exercises || []}
      user={p.user}
      bodyweightKg={profileBodyweightKg(p.user) || 0}
      gender={p.user?.gender}
      onOpenStructural={() => { p.setSelectedExercise(null); p.setView("structural-balance") }}
      onBackToBalance={() => p.setView("balance")}
    />
  ),
  home: (p: AppViewProps) => (
    <HomePage
      banner={p.banner}
      searchQuery={p.searchQuery}
      searching={p.searching}
      onSearchChange={p.handleSearchChange}
      onClearSearch={() => p.setSearchQuery("")}
      schedule={p.user?.schedule}
      workoutLists={p.workoutLists}
      startingSession={p.startingSession}
      onStartSession={p.handleStartSession}
      inactiveReaction={p.homeInactiveReaction}
      onStartFirstWorkout={p.handleStartFirstScheduledWorkout}
    />
  ),
}
