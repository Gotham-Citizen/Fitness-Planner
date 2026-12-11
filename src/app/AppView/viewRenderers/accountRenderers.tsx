// Components
import { AuthTemplate, PlanScheduleView, QuestionnaireView } from "../../../components/index"
import { AccountPage } from "../../AccountPage/AccountPage"
import type { AppViewProps } from "../../appViewProps"
import { PointsShopPage } from "../../PointsShopPage/PointsShopPage"
import { TimerAlertsPage } from "../../TimerAlertsPage/TimerAlertsPage"

export const accountRenderers = {
  account: (p: AppViewProps) => (
    <AccountPage
      key={`${p.user?.id ?? "account"}-${p.user?.name ?? ""}-${p.user?.email ?? ""}-${p.user?.gender ?? ""}-${p.user?.bodyweight ?? ""}-${p.user?.bodyweightUnit ?? ""}-${p.user?.unit ?? ""}-${p.user?.effortScale ?? ""}-${p.user?.timerSound ?? ""}-${p.user?.timerPlaySound ?? ""}-${p.user?.timerVibrate ?? ""}-${p.user?.timerFlash ?? ""}-${p.user?.showMuscleBubbles ?? ""}-${p.user?.memeMode ?? ""}`}
      banner={p.banner}
      user={p.user}
      theme={p.theme}
      onPickTheme={p.handlePickTheme}
      onUpdateProfile={p.handleUpdateProfile}
      onSetTargetWeight={p.handleSetTargetWeight}
      onDeleteAccount={p.handleDeleteAccount}
      onLogout={p.handleLogout}
      onOpenTimerAlerts={() => { p.setSelectedExercise(null); p.setView("timer-alerts") }}
      onOpenQuestionnaire={() => {
        p.setQuestionnaireReturnView("account")
        p.setSelectedExercise(null)
        p.setView("questionnaire")
      }}
      onOpenPlanSchedule={() => { p.setSelectedExercise(null); p.setView("plan-schedule") }}
    />
  ),
  "timer-alerts": (p: AppViewProps) => (
    <TimerAlertsPage
      key={`${p.user?.id ?? "timer-alerts"}-${p.user?.timerSound ?? ""}-${p.user?.timerPlaySound ?? ""}-${p.user?.timerVibrate ?? ""}-${p.user?.timerFlash ?? ""}`}
      banner={p.banner}
      user={p.user}
      onUpdateProfile={p.handleUpdateProfile}
      onBack={() => p.navigateBack("account")}
    />
  ),
  "points-shop": (p: AppViewProps) => (
    <PointsShopPage
      banner={p.banner}
      points={p.points}
      items={p.pointsItems}
      costs={p.pointsCosts}
      today={p.pointsToday}
      redeeming={p.pointsRedeeming}
      onRedeem={p.handleRedeemShopItem}
      onBack={() => p.navigateBack("account")}
    />
  ),
  questionnaire: (p: AppViewProps) => (
    <AuthTemplate banner={p.banner} pageTitle={p.t("questionnaire.title")}>
      <QuestionnaireView
        initialAnswers={{
          goal: p.user?.questionnaire?.goal,
          experience: p.user?.questionnaire?.experience,
          focus: p.user?.questionnaire?.focus,
          scheduleMode: p.user?.questionnaire?.scheduleMode,
          workoutDays: p.user?.questionnaire?.workoutDays,
          restDays: p.user?.questionnaire?.restDays,
          daysPerWeek: p.user?.questionnaire?.daysPerWeek,
          equipment: p.user?.questionnaire?.equipment,
          sessionMinutes: p.user?.questionnaire?.sessionMinutes,
          bodyweight: p.user?.bodyweight,
          bodyweightUnit: p.user?.bodyweightUnit || "kg",
        }}
        onSave={(answers) => p.handleUpdateQuestionnaire(answers)}
        saving={p.savingQuestionnaire}
        onBack={() => p.navigateBack(p.questionnaireReturnView)}
      />
    </AuthTemplate>
  ),
  "plan-schedule": (p: AppViewProps) => (
    <AuthTemplate banner={p.banner} pageTitle={p.t("schedule.title")}>
      <PlanScheduleView
        user={p.user}
        workoutLists={p.workoutLists}
        onUpdateProfile={p.handleUpdateProfile}
        onBack={() => p.navigateBack("account")}
      />
    </AuthTemplate>
  ),
}
