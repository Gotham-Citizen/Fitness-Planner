import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useAppNavigation } from "../useAppNavigation";

const navArgs = (overrides: Record<string, unknown> = {}) => ({
  view: "home",
  authenticated: true,
  openPlannerExercises: vi.fn(),
  goLogin: vi.fn(),
  setView: vi.fn(),
  setNavDirection: vi.fn(),
  setFocusSearchOnNextPlanner: vi.fn(),
  setFriendInviteCode: vi.fn(),
  setSelectedExercise: vi.fn(),
  setSearchQuery: vi.fn(),
  ...overrides,
});

describe("useAppNavigation", () => {
it("navigates with auth checks and search hand-off", () => {
    const args = navArgs();
    const { result } = renderHook(() => useAppNavigation(args as never));
    act(() => result.current.requireAuthOrGo("workouts"));
    expect(args.setSelectedExercise).toHaveBeenCalledWith(null);
    expect(args.setView).toHaveBeenCalledWith("workouts");

    const guestArgs = navArgs({ authenticated: false });
    const guest = renderHook(() => useAppNavigation(guestArgs as never));
    act(() => guest.result.current.requireAuthOrGo("journal"));
    expect(guestArgs.goLogin).toHaveBeenCalledWith("journal");

    act(() => result.current.navigateBack("account"));
    expect(args.setNavDirection).toHaveBeenCalledWith("back");
    expect(args.setSelectedExercise).toHaveBeenCalledWith(null);
    expect(args.setView).toHaveBeenCalledWith("account");

    act(() => result.current.handleSearchChange(" push "));
    expect(args.setSearchQuery).toHaveBeenCalledWith(" push ");
    expect(args.openPlannerExercises).toHaveBeenCalled();
    expect(args.setFocusSearchOnNextPlanner).toHaveBeenCalledWith(true);
    act(() => result.current.handleSearchChange("   "));
    expect(args.openPlannerExercises).toHaveBeenCalledTimes(1);

    const plannerArgs = navArgs({ view: "planner" });
    const planner = renderHook(() => useAppNavigation(plannerArgs as never));
    act(() => planner.result.current.handleSearchChange("push"));
    expect(plannerArgs.openPlannerExercises).not.toHaveBeenCalled();
    expect(plannerArgs.setSearchQuery).toHaveBeenCalledWith("push");
  });

it("handles navigate and tab navigate targets", () => {
    const args = navArgs({ authenticated: false });
    const { result } = renderHook(() => useAppNavigation(args as never));
    act(() => result.current.handleNavigate("friends"));
    expect(args.setFriendInviteCode).toHaveBeenCalledWith(null);
    expect(args.setView).toHaveBeenCalledWith("friends");
    expect(args.setSelectedExercise).toHaveBeenCalledWith(null);

    act(() => result.current.handleNavigate("workouts"));
    expect(args.goLogin).toHaveBeenCalledWith("workouts");

    act(() => result.current.handleTabNavigate("home"));
    act(() => result.current.handleTabNavigate("planner"));
    act(() => result.current.handleTabNavigate("workouts"));
    act(() => result.current.handleTabNavigate("journal"));
    act(() => result.current.handleTabNavigate("balance"));
    const viewCalls = args.setView.mock.calls.length;
    act(() => result.current.handleTabNavigate("friends"));
    expect(args.setView).toHaveBeenCalledWith("home");
    expect(args.setView).toHaveBeenCalledTimes(viewCalls);
    expect(args.openPlannerExercises).toHaveBeenCalled();
    expect(args.goLogin).toHaveBeenCalledWith("journal");
    expect(args.goLogin).toHaveBeenCalledWith("balance");

    const authedArgs = navArgs();
    const authed = renderHook(() => useAppNavigation(authedArgs as never));
    act(() => authed.result.current.handleTabNavigate("workouts"));
    act(() => authed.result.current.handleTabNavigate("journal"));
    act(() => authed.result.current.handleTabNavigate("balance"));
    expect(authedArgs.setView).toHaveBeenCalledWith("balance");
  });
  });
