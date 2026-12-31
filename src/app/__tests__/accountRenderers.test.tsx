import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { accountRenderers } from "../AppView/viewRenderers/accountRenderers";
import type { AppViewProps } from "../appViewProps";

type CapturedProps = Record<string, Record<string, unknown>>;

const captured = vi.hoisted(() => ({} as CapturedProps));

vi.mock("../AppView/lazyPages", () => {
  const page = (name: string) => (props: Record<string, unknown>) => {
    captured[name] = props;
    return null;
  };
  return {
    AccountPage: page("AccountPage"),
    AddFriendPage: page("AddFriendPage"),
    BalancePage: page("BalancePage"),
    FriendsPage: page("FriendsPage"),
    HistoryPage: page("HistoryPage"),
    HomePage: page("HomePage"),
    JournalPage: page("JournalPage"),
    PersonalRecordsPage: page("PersonalRecordsPage"),
    PkHistoryPage: page("PkHistoryPage"),
    PkPage: page("PkPage"),
    PkResultPage: page("PkResultPage"),
    PlannerPage: page("PlannerPage"),
    PointsShopPage: page("PointsShopPage"),
    SessionPage: page("SessionPage"),
    StreakPage: page("StreakPage"),
    SummaryPage: page("SummaryPage"),
    TimerAlertsPage: page("TimerAlertsPage"),
    WorkoutHistoryPage: page("WorkoutHistoryPage"),
    WorkoutsPage: page("WorkoutsPage"),
    PlanScheduleView: page("PlanScheduleView"),
    QuestionnaireView: page("QuestionnaireView"),
  };
});

vi.mock("../../components/templates/AuthTemplate/AuthTemplate", () => ({
  AuthTemplate: (props: { children?: unknown }) => {
    captured.AuthTemplate = props as Record<string, unknown>;
    return props.children ?? null;
  },
}));

const makeProps = () => ({
  view: "home",
  banner: null,
  authenticated: false,
  t: (key: string, opts?: { name?: string }) => (opts?.name ? `${key}:${opts.name}` : key),
  user: null,
  workoutLists: [],
  exercises: null,
  allSessions: [],
  historySessions: [],
  journalSessions: [],
  journalFilterListId: null,
  journalDateKey: null,
  journalLoading: false,
  weighIns: null,
  savingWeighIn: false,
  streakSnapshot: { weeks: 3, totalDays: 9 },
  streakReturnView: "workouts",
  questionnaireReturnView: "account",
  activeSession: null,
  activeSessionList: null,
  summarySession: null,
  summaryList: null,
  historyList: null,
  historySummarySession: null,
  historySummaryList: null,
  pkMatchId: null,
  pkResultMatchId: null,
  pkMatches: [],
  pkBusy: false,
  friends: [],
  friendProfile: null,
  points: 0,
  pointsItems: [],
  pointsCosts: {},
  pointsToday: false,
  pointsRedeeming: false,
  savingQuestionnaire: false,
  plannerTab: "exercises",
  searchQuery: "",
  selectedTarget: null,
  selectedCategory: null,
  focusSearchOnNextPlanner: false,
  pendingAddList: null,
  pendingAddExerciseIds: [],
  pkPick: false,
  hierarchy: [],
  selected: null,
  recentRows: [],
  recentLoading: false,
  sortAlpha: false,
  sortByDifficulty: false,
  homeInactiveReaction: null,
  setQuestionnaireReturnView: vi.fn(),
  setSelectedExercise: vi.fn(),
  setView: vi.fn(),
  setPlannerTab: vi.fn(),
  setSearchQuery: vi.fn(),
  setJournalFilterListId: vi.fn(),
  setJournalDateKey: vi.fn(),
  setHistorySessions: vi.fn(),
  setHistoryList: vi.fn(),
  setHistorySummaryList: vi.fn(),
  setRecentRequested: vi.fn(),
  setSortAlpha: vi.fn(),
  navigateBack: vi.fn(),
  handleUpdateQuestionnaire: vi.fn(),
  handleOpenHistorySummary: vi.fn(),
  handleDoneStreak: vi.fn(),
  handleDonePkResult: vi.fn(),
  handleCardSave: vi.fn(),
  handleSavePkPick: vi.fn(),
  handleBackFromAddFriend: vi.fn(),
  handleBackFromHistorySummary: vi.fn(),
  guardedBackFromSession: vi.fn(),
});

const asProps = (props: ReturnType<typeof makeProps>) => props as unknown as AppViewProps;

beforeEach(() => {
  for (const key of Object.keys(captured)) delete captured[key];
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("accountRenderers", () => {
it("maps the account page actions", () => {
    const anonymous = makeProps();
    render(accountRenderers.account(asProps(anonymous)));
    expect(captured.AccountPage.user).toBeNull();

    const p = makeProps();
    p.user = { id: "u1", name: "Ada", email: "ada@example.com" } as never;
    render(accountRenderers.account(asProps(p)));
    const page = captured.AccountPage;
    expect(page.user).toEqual(p.user);

    act(() => (page.onOpenTimerAlerts as () => void)());
    expect(p.setSelectedExercise).toHaveBeenCalledWith(null);
    expect(p.setView).toHaveBeenCalledWith("timer-alerts");

    act(() => (page.onOpenQuestionnaire as () => void)());
    expect(p.setQuestionnaireReturnView).toHaveBeenCalledWith("account");
    expect(p.setView).toHaveBeenCalledWith("questionnaire");

    act(() => (page.onOpenPlanSchedule as () => void)());
    expect(p.setView).toHaveBeenCalledWith("plan-schedule");
  });

it("maps timer alerts and the points shop back to the account", () => {
    const p = makeProps();
    render(accountRenderers["timer-alerts"](asProps(p)));
    act(() => (captured.TimerAlertsPage.onBack as () => void)());
    expect(p.navigateBack).toHaveBeenCalledWith("account");

    render(accountRenderers["points-shop"](asProps(p)));
    act(() => (captured.PointsShopPage.onBack as () => void)());
    expect(p.navigateBack).toHaveBeenCalledTimes(2);
  });

it("maps questionnaire answers and callbacks", () => {
    const p = makeProps();
    p.user = {
      id: "u1",
      bodyweight: 70,
      questionnaire: {
        goal: "strength",
        experience: "beginner",
        focus: ["chest"],
        scheduleMode: "fixed",
        workoutDays: [1, 3],
        restDays: [2],
        daysPerWeek: 2,
        equipment: ["dumbbells"],
        sessionMinutes: 45,
      },
    } as never;
    render(accountRenderers.questionnaire(asProps(p)));

    expect(captured.QuestionnaireView.initialAnswers).toEqual({
      goal: "strength",
      experience: "beginner",
      focus: ["chest"],
      scheduleMode: "fixed",
      workoutDays: [1, 3],
      restDays: [2],
      daysPerWeek: 2,
      equipment: ["dumbbells"],
      sessionMinutes: 45,
      bodyweight: 70,
      bodyweightUnit: "kg",
    });
    expect(captured.AuthTemplate.pageTitle).toBe("questionnaire.title");

    const answers = { goal: "slim" };
    act(() => (captured.QuestionnaireView.onSave as (a: unknown) => void)(answers));
    expect(p.handleUpdateQuestionnaire).toHaveBeenCalledWith(answers);
    act(() => (captured.QuestionnaireView.onBack as () => void)());
    expect(p.navigateBack).toHaveBeenCalledWith("account");
  });

it("maps the plan schedule page back to the account", () => {
    const p = makeProps();
    render(accountRenderers["plan-schedule"](asProps(p)));
    expect(captured.AuthTemplate.pageTitle).toBe("schedule.title");
    act(() => (captured.PlanScheduleView.onBack as () => void)());
    expect(p.navigateBack).toHaveBeenCalledWith("account");
  });
  });
