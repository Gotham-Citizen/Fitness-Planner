import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { workoutRenderers } from "../AppView/viewRenderers/workoutRenderers";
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

describe("workoutRenderers", () => {
it("maps the workouts page and its goals and presets actions", () => {
    const p = makeProps();
    render(workoutRenderers.workouts(asProps(p)));
    const page = captured.WorkoutsPage;

    expect(page.showGoalsPrompt).toBe(false);
    act(() => (page.onOpenQuestionnaire as () => void)());
    expect(p.setQuestionnaireReturnView).toHaveBeenCalledWith("workouts");
    expect(p.setSelectedExercise).toHaveBeenCalledWith(null);
    expect(p.setView).toHaveBeenCalledWith("questionnaire");

    act(() => (page.onOpenPresets as () => void)());
    expect(p.setPlannerTab).toHaveBeenCalledWith("programs");
    expect(p.setView).toHaveBeenCalledWith("planner");
  });

it("shows the goals prompt only for a signed-in user without a questionnaire", () => {
    const withoutAnswers = makeProps();
    withoutAnswers.authenticated = true;
    withoutAnswers.user = { id: "u1" } as never;
    render(workoutRenderers.workouts(asProps(withoutAnswers)));
    expect(captured.WorkoutsPage.showGoalsPrompt).toBe(true);

    delete captured.WorkoutsPage;
    const withAnswers = makeProps();
    withAnswers.authenticated = true;
    withAnswers.user = { id: "u1", questionnaire: { goal: "strength" } } as never;
    render(workoutRenderers.workouts(asProps(withAnswers)));
    expect(captured.WorkoutsPage.showGoalsPrompt).toBe(false);
  });

it("maps the journal page and defaults for a missing user", () => {
    const p = makeProps();
    render(workoutRenderers.journal(asProps(p)));
    expect(captured.JournalPage.weightUnit).toBe("kg");
    expect(captured.JournalPage.effortScale).toBe("rir");
    expect(captured.JournalPage.exercises).toEqual([]);
    expect(captured.JournalPage.weighInsLoading).toBe(true);

    const signedIn = makeProps();
    signedIn.user = { id: "u1", bodyweightUnit: "lbs", effortScale: "rpe" } as never;
    signedIn.exercises = [{ id: "1" }] as never;
    render(workoutRenderers.journal(asProps(signedIn)));
    expect(captured.JournalPage.weightUnit).toBe("lbs");
    expect(captured.JournalPage.effortScale).toBe("rpe");
    expect(captured.JournalPage.exercises).toEqual([{ id: "1" }]);
  });

it("maps personal records inside the auth template and goes back to the journal", () => {
    const p = makeProps();
    render(workoutRenderers["personal-records"](asProps(p)));
    expect(captured.AuthTemplate.pageTitle).toBe("journal.personalRecords");
    act(() => (captured.PersonalRecordsPage.onBack as () => void)());
    expect(p.setView).toHaveBeenCalledWith("journal");
  });

it("maps streak mode from the return view", () => {
    const p = makeProps();
    render(workoutRenderers.streak(asProps(p)));
    expect(captured.StreakPage.mode).toBe("finish");

    delete captured.StreakPage;
    const fromJournal = makeProps();
    fromJournal.streakReturnView = "journal";
    render(workoutRenderers.streak(asProps(fromJournal)));
    expect(captured.StreakPage.mode).toBe("view");
    act(() => (captured.StreakPage.onDone as () => void)());
    expect(fromJournal.handleDoneStreak).toHaveBeenCalled();
  });

it("maps balance mode and its navigation callbacks", () => {
    const p = makeProps();
    p.view = "balance";
    render(workoutRenderers.balance(asProps(p)));
    expect(captured.BalancePage.mode).toBe("balance");
    act(() => (captured.BalancePage.onOpenStructural as () => void)());
    expect(p.setSelectedExercise).toHaveBeenCalledWith(null);
    expect(p.setView).toHaveBeenCalledWith("structural-balance");

    delete captured.BalancePage;
    const structural = makeProps();
    structural.view = "structural-balance";
    render(workoutRenderers.balance(asProps(structural)));
    expect(captured.BalancePage.mode).toBe("structural");
    act(() => (captured.BalancePage.onBackToBalance as () => void)());
    expect(structural.setView).toHaveBeenCalledWith("balance");
  });

it("clears the home search", () => {
    const p = makeProps();
    render(workoutRenderers.home(asProps(p)));
    act(() => (captured.HomePage.onClearSearch as () => void)());
    expect(p.setSearchQuery).toHaveBeenCalledWith("");
  });
  });
