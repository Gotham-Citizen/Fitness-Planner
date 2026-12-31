import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sessionRenderers } from "../AppView/viewRenderers/sessionRenderers";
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

describe("sessionRenderers", () => {
it("maps the active session page and defaults", () => {
    const p = makeProps();
    p.activeSession = { id: "s1" } as never;
    p.activeSessionList = { id: "l1", name: "Push" } as never;
    render(sessionRenderers.session(asProps(p)));
    const page = captured.SessionPage;
    expect(page.pageTitle).toBe("session.activeTitle:Push");
    expect(page.effortScale).toBe("rir");
    expect(page.timerVibrate).toBe(1);
    expect(page.timerFlash).toBe(0);
    expect(page.defaultWeightUnit).toBe("kg");
    act(() => (page.onBack as () => void)());
    expect(p.guardedBackFromSession).toHaveBeenCalled();
  });

it("falls back to the app name and the user's settings for a session", () => {
    const p = makeProps();
    p.user = { id: "u1", effortScale: "rpe", timerSound: "chime", timerPlaySound: 0, timerVibrate: 0, timerFlash: 1, unit: "lbs" } as never;
    render(sessionRenderers.session(asProps(p)));
    const page = captured.SessionPage;
    expect(page.pageTitle).toBe("session.activeTitle:common.appName");
    expect(page.effortScale).toBe("rpe");
    expect(page.timerVibrate).toBe(0);
    expect(page.timerFlash).toBe(1);
    expect(page.defaultWeightUnit).toBe("lbs");
    expect(page.timerSound).toBe("off");
  });

it("maps the summary and history pages", () => {
    const p = makeProps();
    p.summarySession = { id: "s1" } as never;
    p.summaryList = { id: "l1", name: "Push" } as never;
    render(sessionRenderers.summary(asProps(p)));
    expect(captured.SummaryPage.pageTitle).toBe("summary.complete");
    expect(captured.SummaryPage.weightUnit).toBe("kg");

    render(sessionRenderers.history(asProps(p)));
    expect(captured.HistoryPage.pageTitle).toBe("history.title:common.appName");
  });

it("maps workout history and clears navigation state on back", () => {
    const p = makeProps();
    render(sessionRenderers["workout-history"](asProps(p)));
    const page = captured.WorkoutHistoryPage;
    act(() => (page.onBack as () => void)());
    expect(p.setHistorySessions).toHaveBeenCalledWith([]);
    expect(p.setHistoryList).toHaveBeenCalledWith(null);
    expect(p.setHistorySummaryList).toHaveBeenCalledWith(null);
    expect(p.setView).toHaveBeenCalledWith("journal");

    act(() => (page.onOpenSummary as (s: unknown) => void)("s9"));
    expect(p.handleOpenHistorySummary).toHaveBeenCalledWith("s9", "workout-history");
  });

it("maps history summary and falls back to the history list", () => {
    const p = makeProps();
    p.historyList = { id: "l1", name: "Legs" } as never;
    render(sessionRenderers["history-summary"](asProps(p)));
    expect(captured.SummaryPage.pageTitle).toBe("history.title:Legs");
    expect(captured.SummaryPage.list).toEqual({ id: "l1", name: "Legs" });
    expect(captured.SummaryPage.mode).toBe("history");
    act(() => (captured.SummaryPage.onBack as () => void)());
    expect(p.handleBackFromHistorySummary).toHaveBeenCalled();

    delete captured.SummaryPage;
    const explicit = makeProps();
    explicit.historyList = { id: "l1", name: "Legs" } as never;
    explicit.historySummaryList = { id: "l2", name: "Arms" } as never;
    render(sessionRenderers["history-summary"](asProps(explicit)));
    expect(captured.SummaryPage.list).toEqual({ id: "l2", name: "Arms" });

    delete captured.SummaryPage;
    const empty = makeProps();
    render(sessionRenderers["history-summary"](asProps(empty)));
    expect(captured.SummaryPage.pageTitle).toBe("history.title:common.appName");
    expect(captured.SummaryPage.heroTitle).toBeNull();
  });
  });
