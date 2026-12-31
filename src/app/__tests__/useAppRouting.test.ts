import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type {  AppView } from "../../hooks/index";

import { useAppRouting } from "../useAppRouting";

const routingArgs = (overrides: Record<string, unknown> = {}) => ({
  showAuthGate: false,
  activeView: "home",
  authGateTab: null,
  plannerTab: "exercises",
  navDirection: null,
  selectedExercise: null,
  memeReaction: null,
  streakReturnView: "journal",
  historyReturnView: "journal",
  questionnaireReturnView: "account",
  prevView: null,
  setView: vi.fn(),
  navigateBack: vi.fn(),
  goHome: vi.fn(),
  handleCloseDetail: vi.fn(),
  handleDoneSummary: vi.fn(),
  handleBackFromHistory: vi.fn(),
  handleBackFromHistorySummary: vi.fn(),
  handleDoneStreak: vi.fn(async () => undefined),
  handleBackFromPkHistory: vi.fn(),
  handleBackFromAddFriend: vi.fn(),
  handleBackFromPk: vi.fn(),
  handleDonePkResult: vi.fn(),
  guardedBackFromSession: vi.fn(),
  setHistorySessions: vi.fn(),
  setHistoryList: vi.fn(),
  setHistorySummaryList: vi.fn(),
  ...overrides,
});

const renderRouting = (overrides: Record<string, unknown> = {}) => {
  const args = routingArgs(overrides);
  const hook = renderHook((props) => useAppRouting(props as never), { initialProps: args });
  return { args, hook };
};

describe("useAppRouting", () => {
it("maps back actions for every page", () => {
    const table: Array<[AppView, keyof ReturnType<typeof routingArgs>]> = [
      ["session", "guardedBackFromSession"],
      ["summary", "handleDoneSummary"],
      ["history", "handleBackFromHistory"],
      ["history-summary", "handleBackFromHistorySummary"],
      ["streak", "handleDoneStreak"],
      ["pk-history", "handleBackFromPkHistory"],
      ["add-friend", "handleBackFromAddFriend"],
      ["pk", "handleBackFromPk"],
      ["pk-result", "handleDonePkResult"],
    ];
    for (const [view, key] of table) {
      const { args, hook } = renderRouting({ activeView: view });
      expect(hook.result.current.canSwipeBack).toBe(true);
      act(() => hook.result.current.handleSwipeBack());
      expect(args[key]).toHaveBeenCalled();
    }

    const history = renderRouting({ activeView: "workout-history" });
    act(() => history.hook.result.current.handleSwipeBack());
    expect(history.args.setHistorySessions).toHaveBeenCalledWith([]);
    expect(history.args.setHistoryList).toHaveBeenCalledWith(null);
    expect(history.args.setHistorySummaryList).toHaveBeenCalledWith(null);
    expect(history.args.setView).toHaveBeenCalledWith("journal");

    const records = renderRouting({ activeView: "personal-records" });
    act(() => records.hook.result.current.handleSwipeBack());
    expect(records.args.setView).toHaveBeenCalledWith("journal");

    const balance = renderRouting({ activeView: "structural-balance" });
    act(() => balance.hook.result.current.handleSwipeBack());
    expect(balance.args.setView).toHaveBeenCalledWith("balance");

    const account = renderRouting({ activeView: "account", prevView: "friends" });
    act(() => account.hook.result.current.handleSwipeBack());
    expect(account.args.navigateBack).toHaveBeenCalledWith("friends");
    const accountHome = renderRouting({ activeView: "account", prevView: null });
    act(() => accountHome.hook.result.current.handleSwipeBack());
    expect(accountHome.args.navigateBack).toHaveBeenCalledWith("home");

    for (const view of ["timer-alerts", "plan-schedule"] as AppView[]) {
      const page = renderRouting({ activeView: view });
      act(() => page.hook.result.current.handleSwipeBack());
      expect(page.args.navigateBack).toHaveBeenCalledWith("account");
    }
    const questionnaire = renderRouting({ activeView: "questionnaire", questionnaireReturnView: "workouts" });
    act(() => questionnaire.hook.result.current.handleSwipeBack());
    expect(questionnaire.args.navigateBack).toHaveBeenCalledWith("workouts");

    const friends = renderRouting({ activeView: "friends", prevView: null });
    act(() => friends.hook.result.current.handleSwipeBack());
    expect(friends.args.navigateBack).toHaveBeenCalledWith("home");
    const friendsBack = renderRouting({ activeView: "friends", prevView: "workouts" });
    act(() => friendsBack.hook.result.current.handleSwipeBack());
    expect(friendsBack.args.navigateBack).toHaveBeenCalledWith("workouts");

    const unknown = renderRouting({ activeView: "unknown" });
    expect(unknown.hook.result.current.resolveBackAction()).toBeNull();
    expect(unknown.hook.result.current.canSwipeBack).toBe(false);
  });

it("handles the auth gate and exercise detail", () => {
    const gate = renderRouting({ showAuthGate: true, activeView: "auth", authGateTab: "workouts" });
    expect(gate.hook.result.current.pageTransition).toMatchObject({ key: "auth", depth: 0 });
    expect(gate.hook.result.current.resolveBackAction()).toBe(gate.args.goHome);
    expect(gate.hook.result.current.tabId).toBe("workouts");
    expect(gate.hook.result.current.swipeTabIndex).toBe(3);
    expect(gate.hook.result.current.swipeTabsEnabled).toBe(true);

    const detail = renderRouting({
      activeView: "planner",
      selectedExercise: { id: "e1" },
    });
    expect(detail.hook.result.current.resolveBackAction()).toBe(detail.args.handleCloseDetail);
    expect(detail.hook.result.current.pageTransition).toMatchObject({ key: "exercise:e1", depth: 1 });
    expect(detail.hook.result.current.swipeTabsEnabled).toBe(false);
  });

it("maps tabs and swipe stops", () => {
    const cases: Array<[Record<string, unknown>, string | null, number, boolean]> = [
      [{ activeView: "home" }, "home", 0, true],
      [{ activeView: "planner", plannerTab: "exercises" }, "planner", 1, true],
      [{ activeView: "planner", plannerTab: "programs" }, "planner", 2, true],
      [{ activeView: "friends" }, null, -1, false],
      [{ activeView: "add-friend" }, null, -1, false],
      [{ activeView: "journal" }, "journal", 4, true],
      [{ activeView: "personal-records" }, "journal", 4, true],
      [{ activeView: "history-summary", historyReturnView: "journal" }, "journal", 4, true],
      [{ activeView: "history-summary", historyReturnView: "history" }, "workouts", 3, true],
      [{ activeView: "streak", streakReturnView: "journal" }, "journal", 4, true],
      [{ activeView: "streak", streakReturnView: "workouts" }, "workouts", 3, true],
      [{ activeView: "structural-balance" }, "balance", 5, true],
      [{ activeView: "account" }, "home", -1, false],
      [{ activeView: "home", memeReaction: { id: "m" } }, "home", 0, false],
      [{ activeView: "home", selectedExercise: { id: "e1" } }, "home", 0, false],
      [{ showAuthGate: true, authGateTab: "planner", plannerTab: "programs" }, "planner", 1, true],
    ];
    for (const [overrides, tabId, swipeTabIndex, enabled] of cases) {
      const { hook } = renderRouting(overrides);
      expect(hook.result.current.tabId).toBe(tabId);
      expect(hook.result.current.swipeTabIndex).toBe(swipeTabIndex);
      expect(hook.result.current.swipeTabsEnabled).toBe(enabled);
    }
  });
  });
