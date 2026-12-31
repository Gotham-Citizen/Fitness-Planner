import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { plannerRenderers } from "../AppView/viewRenderers/plannerRenderers";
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

describe("plannerRenderers", () => {
it("maps the planner page and derived flags", () => {
    const p = makeProps();
    p.user = { id: "u1" } as never;
    render(plannerRenderers.planner(asProps(p)));
    const page = captured.PlannerPage;
    expect(page.authenticated).toBe(true);
    expect(page.activeTab).toBe("exercises");

    act(() => (page.onClearSearch as () => void)());
    expect(p.setSearchQuery).toHaveBeenCalledWith("");
    act(() => (page.onRequestRecent as () => void)());
    expect(p.setRecentRequested).toHaveBeenCalledWith(true);

    act(() => (page.onToggleSortAlpha as () => void)());
    const toggle = (p.setSortAlpha as unknown as { mock: { calls: ((prev: boolean) => boolean)[][] } }).mock.calls[0][0];
    expect(toggle(false)).toBe(true);
    expect(toggle(true)).toBe(false);
  });

it("marks the planner unauthenticated without a user", () => {
    const p = makeProps();
    render(plannerRenderers.planner(asProps(p)));
    expect(captured.PlannerPage.authenticated).toBe(false);
  });

it("proposes the movement from the add button while picking for a PK", () => {
    const p = makeProps();
    p.pkPick = true;
    p.handleSavePkPick = vi.fn();
    p.handleCardSave = vi.fn();
    render(plannerRenderers.planner(asProps(p)));

    const exercise = { id: "e1", name: "Bench" };
    act(() => (captured.PlannerPage.onSaveExercise as (it: unknown) => void)(exercise));
    expect(p.handleSavePkPick).toHaveBeenCalledWith(exercise);
    expect(p.handleCardSave).not.toHaveBeenCalled();

    // Outside PK picking the same button keeps the normal list flow.
    const normal = makeProps();
    normal.handleSavePkPick = vi.fn();
    normal.handleCardSave = vi.fn();
    render(plannerRenderers.planner(asProps(normal)));
    act(() => (captured.PlannerPage.onSaveExercise as (it: unknown) => void)(exercise));
    expect(normal.handleCardSave).toHaveBeenCalledWith(exercise);
    expect(normal.handleSavePkPick).not.toHaveBeenCalled();
  });
  });
