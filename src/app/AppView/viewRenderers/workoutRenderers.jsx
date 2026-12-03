// Components
import { AuthTemplate } from "../../../components/index.js"
import { BalancePage } from "../../BalancePage/BalancePage.jsx"
import { HomePage } from "../../HomePage/HomePage.jsx"
import { JournalPage } from "../../JournalPage/JournalPage.jsx"
import { PersonalRecordsPage } from "../../PersonalRecordsPage/PersonalRecordsPage.jsx"
import { StreakPage } from "../../StreakPage/StreakPage.jsx"
import { WorkoutsPage } from "../../WorkoutsPage/WorkoutsPage.jsx"

// Utils
import { profileBodyweightKg } from "../../../lib/bodyweight.js"

export const workoutRenderers = {
  workouts: (p) => (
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
  journal: (p) => (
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
  "personal-records": (p) => (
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
  streak: (p) => (
    <AuthTemplate banner={p.banner} pageTitle={p.t("journal.streakPageTitle")}>
      <StreakPage
        weeks={p.streakSnapshot.weeks}
        totalDays={p.streakSnapshot.totalDays}
        mode={p.streakReturnView === "journal" ? "view" : "finish"}
        onDone={p.handleDoneStreak}
      />
    </AuthTemplate>
  ),
  balance: (p) => (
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
  home: (p) => (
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
