import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { friendRenderers } from "../AppView/viewRenderers/friendRenderers";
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

describe("pkRenderers and friendRenderers", () => {
it("maps friend pages", () => {
    const p = makeProps();
    p.user = { id: "u1" } as never;
    p.friendProfile = { id: "u2" } as never;
    render(friendRenderers.friends(asProps(p)));
    expect(captured.FriendsPage.user).toEqual(p.user);
    render(friendRenderers["add-friend"](asProps(p)));
    expect(captured.AddFriendPage.friendProfile).toEqual({ id: "u2" });
    act(() => (captured.AddFriendPage.handleBackFromAddFriend as () => void)());
    expect(p.handleBackFromAddFriend).toHaveBeenCalled();

    const friendsEl = friendRenderers.friends(asProps(p));
    expect(friendsEl.key).toBe("u1");
    const addEl = friendRenderers["add-friend"](asProps(p));
    expect(addEl.key).toBe("u1");

    // Without a user the key falls back to the view name.
    const anonymous = makeProps();
    anonymous.user = null;
    expect(friendRenderers.friends(asProps(anonymous)).key).toBe("friends");
    expect(friendRenderers["add-friend"](asProps(anonymous)).key).toBe("add-friend");
  });
  });
