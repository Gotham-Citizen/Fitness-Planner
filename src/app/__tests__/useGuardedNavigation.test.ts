import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useGuardedNavigation } from "../useGuardedNavigation";

const makeArgs = (overrides: Record<string, unknown> = {}) => ({
  requestLeave: vi.fn((action: () => void) => action()),
  clearMeme: vi.fn(),
  setPostFinishGuard: vi.fn(),
  handleTabNavigate: vi.fn(),
  activeView: "home",
  handleNavigate: vi.fn(),
  goHome: vi.fn(),
  goLogin: vi.fn(),
  handleBackFromSession: vi.fn(),
  handleBackFromAddFriend: vi.fn(),
  setFriendInviteCode: vi.fn(),
  setView: vi.fn(),
  setSelectedExercise: vi.fn(),
  showAuthGate: false,
  plannerTab: "exercises",
  setPlannerTab: vi.fn(),
  refreshShop: vi.fn(async () => undefined),
  ...overrides,
});

describe("useGuardedNavigation", () => {
it("runs direct actions and guards every navigation entry", () => {
    const args = makeArgs();
    const { result } = renderHook(() => useGuardedNavigation(args as never));
    act(() => result.current.guardedTabNavigate("home"));
    expect(args.requestLeave).not.toHaveBeenCalled();
    expect(args.clearMeme).toHaveBeenCalled();
    expect(args.setPostFinishGuard).toHaveBeenCalledWith(false);
    expect(args.handleTabNavigate).toHaveBeenCalledWith("home");

    act(() => result.current.guardedTabNavigate("workouts"));
    act(() => result.current.guardedNavigate("account"));
    act(() => result.current.guardedGoHome());
    act(() => result.current.guardedLogin());
    act(() => result.current.guardedOpenAccount());
    act(() => result.current.guardedOpenFriends());
    act(() => result.current.guardedOpenShop());
    act(() => result.current.guardedOpenAddFriend());
    act(() => result.current.guardedBackFromAddFriend());
    act(() => result.current.guardedBackFromSession());
    expect(args.handleNavigate).toHaveBeenCalledWith("account");
    expect(args.goHome).toHaveBeenCalled();
    expect(args.goLogin).toHaveBeenCalled();
    expect(args.setView).toHaveBeenCalledWith("account");
    expect(args.setView).toHaveBeenCalledWith("friends");
    expect(args.setView).toHaveBeenCalledWith("points-shop");
    expect(args.refreshShop).toHaveBeenCalled();
    expect(args.setView).toHaveBeenCalledWith("add-friend");
    expect(args.handleBackFromAddFriend).toHaveBeenCalled();
    expect(args.handleBackFromSession).toHaveBeenCalled();
  });

it("keeps planner state on swipe and can defer through requestLeave", () => {
    const pending: Array<() => void> = [];
    const args = makeArgs({
      requestLeave: vi.fn((action: () => void) => pending.push(action)),
      showAuthGate: true,
      plannerTab: "exercises",
    });
    const { result } = renderHook(() => useGuardedNavigation(args as never));
    act(() => result.current.guardedSwipeNavigate("planner-programs"));
    act(() => result.current.guardedSwipeNavigate("home"));
    expect(args.setPlannerTab).not.toHaveBeenCalled();
    act(() => pending.splice(0).forEach((run) => run()));
    expect(args.setPlannerTab).toHaveBeenCalledWith("exercises");
    expect(args.setView).toHaveBeenCalledWith("planner");
    expect(args.setSelectedExercise).toHaveBeenCalledWith(null);
    expect(args.handleTabNavigate).toHaveBeenCalledWith("home");

    const gate = makeArgs({ requestLeave: vi.fn((action: () => void) => action()), showAuthGate: false });
    const second = renderHook(() => useGuardedNavigation(gate as never));
    act(() => second.result.current.guardedSwipeNavigate("planner-programs"));
    expect(gate.setPlannerTab).toHaveBeenCalledWith("programs");
  });
  });
