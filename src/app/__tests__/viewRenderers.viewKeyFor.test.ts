import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VIEW_RENDERERS,viewKeyFor } from "../AppView/viewRenderers/index";
import type {  AppViewProps } from "../appViewProps";

import "../../utils/i18n";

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

describe("viewRenderers (part 1)", () => {
const media = (matches = false) => ({
  matches,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => media()));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("viewKeyFor", () => {
it("falls back for missing state and maps structural balance", () => {
    const base = { view: "planner" };
    expect(viewKeyFor(base as never)).toBe("planner");
    expect(viewKeyFor({ view: "session" } as never)).toBe("planner");
    expect(viewKeyFor({ view: "session", activeSession: {}, activeSessionList: {} } as never)).toBe("session");
    expect(viewKeyFor({ view: "summary", summarySession: {}, summaryList: {} } as never)).toBe("summary");
    expect(viewKeyFor({ view: "summary" } as never)).toBe("planner");
    expect(viewKeyFor({ view: "history", historyList: { id: "l1" } } as never)).toBe("history");
    expect(viewKeyFor({ view: "history" } as never)).toBe("planner");
    expect(viewKeyFor({ view: "history-summary", historySummarySession: {}, historyList: {} } as never)).toBe("history-summary");
    expect(viewKeyFor({ view: "history-summary", historySummarySession: {} } as never)).toBe("planner");
    expect(viewKeyFor({ view: "pk", pkMatchId: "m1" } as never)).toBe("pk");
    expect(viewKeyFor({ view: "pk" } as never)).toBe("friends");
    expect(viewKeyFor({ view: "pk-result", pkResultMatchId: "r1" } as never)).toBe("pk-result");
    expect(viewKeyFor({ view: "pk-result" } as never)).toBe("workouts");
    expect(viewKeyFor({ view: "structural-balance" } as never)).toBe("balance");
    expect(viewKeyFor({ view: "missing" } as never)).toBe("planner");
  });
  });
});

describe("viewRenderers (part 2)", () => {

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

describe("viewKeyFor and the renderer map", () => {
it("keeps valid views and falls back on missing data", () => {
    const p = makeProps();
    expect(viewKeyFor({ ...asProps(p), view: "home" } as AppViewProps)).toBe("home");
    expect(viewKeyFor({ ...asProps(p), view: "unknown" } as AppViewProps)).toBe("planner");

    expect(viewKeyFor({ ...asProps(p), view: "session" } as AppViewProps)).toBe("planner");
    expect(
      viewKeyFor({ ...asProps(p), view: "session", activeSession: { id: "s1" }, activeSessionList: { id: "l1" } } as unknown as AppViewProps),
    ).toBe("session");

    expect(viewKeyFor({ ...asProps(p), view: "summary" } as AppViewProps)).toBe("planner");
    expect(
      viewKeyFor({ ...asProps(p), view: "summary", summarySession: { id: "s1" }, summaryList: { id: "l1" } } as unknown as AppViewProps),
    ).toBe("summary");

    expect(viewKeyFor({ ...asProps(p), view: "history" } as AppViewProps)).toBe("planner");
    expect(
      viewKeyFor({ ...asProps(p), view: "history", historyList: { id: "l1" } } as unknown as AppViewProps),
    ).toBe("history");

    expect(viewKeyFor({ ...asProps(p), view: "history-summary" } as AppViewProps)).toBe("planner");
    expect(
      viewKeyFor({
        ...asProps(p),
        view: "history-summary",
        historySummarySession: { id: "s1" },
        historyList: { id: "l1" },
      } as unknown as AppViewProps),
    ).toBe("history-summary");

    expect(viewKeyFor({ ...asProps(p), view: "pk" } as AppViewProps)).toBe("friends");
    expect(viewKeyFor({ ...asProps(p), view: "pk", pkMatchId: "m1" } as unknown as AppViewProps)).toBe("pk");

    expect(viewKeyFor({ ...asProps(p), view: "pk-result" } as AppViewProps)).toBe("workouts");
    expect(viewKeyFor({ ...asProps(p), view: "pk-result", pkResultMatchId: "m1" } as unknown as AppViewProps)).toBe("pk-result");

    expect(viewKeyFor({ ...asProps(p), view: "structural-balance" } as AppViewProps)).toBe("balance");
  });

it("contains every view renderer", () => {
    expect(Object.keys(VIEW_RENDERERS).sort()).toEqual(
      [
        "account",
        "add-friend",
        "balance",
        "friends",
        "history",
        "history-summary",
        "home",
        "journal",
        "personal-records",
        "pk",
        "pk-history",
        "pk-result",
        "plan-schedule",
        "planner",
        "points-shop",
        "questionnaire",
        "session",
        "streak",
        "summary",
        "timer-alerts",
        "workout-history",
        "workouts",
      ].sort(),
    );
  });
  });
});
