import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { usePkFlow } from "../usePkFlow";

import type { Exercise } from "../../types/exercise";
import type { PkMatch } from "../../types/pk";
import type { Session, WorkoutList } from "../../types/workout";

const list = { id: "l1", name: "Push", exercises: [] } as unknown as WorkoutList;

const session = { id: "s1", sets: [] } as unknown as Session;

const exercise = { id: "e1", name: "Bench" } as unknown as Exercise;

const pkArgs = () => ({
  pkMatchId: "m1",
  setPkMatchId: vi.fn(),
  pkResultMatchId: "r1",
  setPkResultMatchId: vi.fn(),
  pkResultReturnView: "workouts",
  setPkResultReturnView: vi.fn(),
  setPkSessionId: vi.fn(),
  pkPick: null as { matchId: string } | null,
  setPkPick: vi.fn(),
  startPk: vi.fn(async () => ({ id: "m2" }) as PkMatch | null),
  cancelPk: vi.fn(async () => undefined),
  removePkMatch: vi.fn(async () => undefined),
  respondPk: vi.fn(async () => ({ id: "m1" }) as PkMatch | null),
  refreshPkMatches: vi.fn(async () => []),
  setActiveSession: vi.fn(),
  setActiveSessionList: vi.fn(),
  setView: vi.fn(),
  setSelectedExercise: vi.fn(),
  setPlannerTab: vi.fn(),
  setPostFinishGuard: vi.fn(),
  setStreakSnapshot: vi.fn(),
  showError: vi.fn(),
  translate: vi.fn((key: string) => key),
});

describe("usePkFlow", () => {
it("starts, opens, picks and resumes PK matches", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, status: 200, json: async () => ({}) } as Response);
    const args = pkArgs();
    const { result, rerender } = renderHook((props) => usePkFlow(props as never), { initialProps: args });
    await act(async () => {
      await result.current.handleStartPk(null);
      await result.current.handleStartPk({ id: "u2" });
    });
    expect(args.startPk).toHaveBeenCalledWith("u2");
    expect(args.setPkMatchId).toHaveBeenCalledWith("m2");
    expect(args.setView).toHaveBeenCalledWith("pk");
    act(() => result.current.handleOpenPk("m9"));
    expect(args.setPkMatchId).toHaveBeenCalledWith("m9");
    act(() => result.current.handleOpenPkExercisePicker("m7"));
    expect(args.setPkPick).toHaveBeenCalledWith({ matchId: "m7" });
    act(() => result.current.handleOpenPkExercisePicker("m7", ["e1"]));
    expect(args.setPkPick).toHaveBeenCalledWith({ matchId: "m7", addedIds: ["e1"] });
    expect(args.setPlannerTab).toHaveBeenCalledWith("exercises");
    expect(args.setSelectedExercise).toHaveBeenCalledWith(null);
    expect(args.setView).toHaveBeenCalledWith("planner");

    await act(async () => {
      await result.current.handleSavePkPick(exercise);
    });
    expect(args.setPkPick).not.toHaveBeenCalledWith(null);
    rerender({ ...args, pkPick: { matchId: "m7" } });
    await act(async () => {
      await result.current.handleSavePkPick(exercise);
    });
    expect(args.setPkPick).toHaveBeenCalledWith(null);
    expect(args.setSelectedExercise).toHaveBeenCalledWith(null);
    expect(args.setView).toHaveBeenCalledWith("pk");
    act(() => result.current.handleBackFromPk());
    expect(args.setPkMatchId).toHaveBeenCalledWith(null);
    expect(args.setView).toHaveBeenCalledWith("friends");
    expect(args.refreshPkMatches).toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

it("enters sessions and handles results, responses and history", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, status: 200, json: async () => ({}) } as Response);
    const args = pkArgs();
    const { result, rerender } = renderHook((props) => usePkFlow(props as never), { initialProps: args });
    act(() => {
      result.current.handleStartPkSession({ match: null, session: null, list: null });
    });
    expect(args.setActiveSession).not.toHaveBeenCalled();
    act(() => {
      result.current.handleStartPkSession({ match: { id: "m5" } as PkMatch, session, list });
    });
    expect(args.setPkResultMatchId).toHaveBeenCalledWith("m5");
    act(() => {
      result.current.handleStartPkSession({ match: null, session, list });
    });
    expect(args.setPkResultMatchId).toHaveBeenCalledWith("m1");
    expect(args.setPkSessionId).toHaveBeenCalledWith("s1");
    expect(args.setActiveSession).toHaveBeenCalledWith(session);
    expect(args.setActiveSessionList).toHaveBeenCalledWith(list);
    expect(args.setView).toHaveBeenCalledWith("session");

    await act(async () => {
      await result.current.handleResumePkSession({ id: "m1" } as PkMatch);
    });
    const badArgs = pkArgs();
    badArgs.respondPk.mockResolvedValueOnce(null);
    badArgs.startPk.mockResolvedValueOnce(null);
    const badHook = renderHook(() => usePkFlow(badArgs as never));
    await act(async () => {
      await badHook.result.current.handleStartPk({ id: "u2" });
      await badHook.result.current.handleAcceptPk("m1");
    });
    expect(badArgs.setPkMatchId).not.toHaveBeenCalled();

    act(() => {
      result.current.handleOpenPkResult("m3");
      result.current.handleOpenPkResultFromHistory("m4");
      result.current.handleCancelPk("m1");
      result.current.handleDeclinePk("m1");
      result.current.handleOpenPkHistory();
      result.current.handleBackFromPkHistory();
    });
    expect(args.setPkResultReturnView).toHaveBeenCalledWith("workouts");
    expect(args.setPkResultReturnView).toHaveBeenCalledWith("pk-history");
    expect(args.setView).toHaveBeenCalledWith("pk-history");
    expect(args.setView).toHaveBeenCalledWith("friends");
    await act(async () => {
      await result.current.handleAcceptPk("m1");
      await result.current.handleDeletePkMatch("r1");
      await result.current.handleDeletePkMatch("other-id");
    });
    expect(args.setPkMatchId).toHaveBeenCalledWith("m1");
    expect(args.removePkMatch).toHaveBeenCalledWith("r1");
    expect(args.setPkResultMatchId).toHaveBeenCalledWith(null);

    const conflictArgs = pkArgs();
    conflictArgs.pkPick = { matchId: "m7" };
    const conflictHook = renderHook(() => usePkFlow(conflictArgs as never));
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: false,
      status: 409,
      json: async () => ({ error: "Already proposed", code: "PK_CONFLICT" }),
    }) as Response));
    await act(async () => {
      await conflictHook.result.current.handleSavePkPick(exercise);
    });
    expect(conflictArgs.showError).toHaveBeenCalledWith("pk.proposeExists");
    expect(conflictArgs.setSelectedExercise).toHaveBeenCalledWith(null);

    const failedArgs = pkArgs();
    failedArgs.pkPick = { matchId: "m7" };
    const failedHook = renderHook(() => usePkFlow(failedArgs as never));
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: false,
      status: 500,
      json: async () => ({ error: "Server down" }),
    }) as Response));
    await act(async () => {
      await failedHook.result.current.handleSavePkPick(exercise);
    });
    expect(failedArgs.showError).toHaveBeenCalledWith("pk.proposeError");
    vi.unstubAllGlobals();
    act(() => result.current.handleDonePkResult());
    expect(args.setStreakSnapshot).toHaveBeenCalledWith({ weeks: 0, totalDays: 0 });
    expect(args.setPostFinishGuard).toHaveBeenCalledWith(false);

    rerender({ ...args, pkResultReturnView: "pk-history" });
    act(() => result.current.handleDonePkResult());
    expect(args.setView).toHaveBeenCalledWith("pk-history");
    fetchSpy.mockRestore();
  });

it("handles resume, cancel, accept and decline failures", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network down"));
    const args = pkArgs();
    args.cancelPk.mockRejectedValueOnce(new Error("cancel failed"));
    args.respondPk.mockRejectedValueOnce(new Error("accept failed"));
    const { result } = renderHook(() => usePkFlow(args as never));
    await act(async () => {
      await result.current.handleResumePkSession({ id: "m1" } as PkMatch);
    });
    expect(errorSpy).toHaveBeenCalled();
    expect(args.showError).toHaveBeenCalledWith("pk.readyError");

    act(() => result.current.handleCancelPk("m1"));
    await act(async () => {
      await result.current.handleAcceptPk("m1");
    });
    expect(args.setView).not.toHaveBeenCalledWith("pk");

    args.respondPk.mockRejectedValueOnce(new Error("decline failed"));
    act(() => result.current.handleDeclinePk("m1"));
    await act(async () => { await Promise.resolve(); });
    expect(args.respondPk).toHaveBeenCalledWith("m1", false);
    fetchSpy.mockRestore();
    errorSpy.mockRestore();
  });
  });
