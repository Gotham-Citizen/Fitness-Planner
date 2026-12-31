import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSessionActions } from "../useSessionActions";

import { PRESETS } from "../../lib/presets";

import type { Exercise, Session, WorkoutList } from "../../types/index"

describe("useSessionActions (part 1)", () => {
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

const mockFetch = (handler: Handler) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

beforeEach(() => {
  vi.useRealTimers();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const catalog = [...new Set(PRESETS.flatMap((p) => p.slots.map((s) => s.exercise)))].map(
  (name, index) => ({ id: String(index + 1), name, category: "chest", target: "chest", equipment: "barbell", difficulty: 2 }) as Exercise,
);

const list = { id: "l1", name: "Push", exercises: [] } as unknown as WorkoutList;

const session = { id: "s1", sets: [] } as unknown as Session;

describe("useSessionActions", () => {
it("starts, validates and finishes sessions", async () => {
    let mode = "ok";
    mockFetch((url, init) => {
      if (url === "/api/workoutlists/l1/sessions" && init?.method === "POST") {
        if (mode === "startFail") return json({ error: "Start failed" }, 500);
        return json(session);
      }
      if (url === "/api/sessions/s1/complete" && init?.method === "PUT") {
        if (mode === "incomplete") return json({ error: "Incomplete", code: "INCOMPLETE_SETS" }, 400);
        if (mode === "finishFail") return json({ error: "Server down" }, 500);
        if (mode === "emptyResult") return json(null);
        return json({ id: "s1", completedAt: "2026-01-01T10:00:00Z", sets: [{ id: "set1", reps: 5 }] });
      }
      return json({}, 404);
    });
    const active = { id: "s1", listId: "l1", sets: [{ id: "set1", reps: 5, weight: 50, weightUnit: "kg" }] } as unknown as Session;
    const args = {
      authenticated: true,
      goLogin: vi.fn(),
      user: { id: "u1", gender: "male", schedule: { mode: "fixed", weekStartsOn: 0, fixed: { [String(new Date().getDay())]: "l1" } } },
      workoutLists: [list],
      exercises: catalog,
      activeSession: active,
      activeSessionList: list,
      setActiveSession: vi.fn(),
      setActiveSessionList: vi.fn(),
      setView: vi.fn(),
      allSessions: [],
      setAllSessions: vi.fn(),
      setSessionTick: vi.fn((update: unknown) => { if (typeof update === "function") (update as (n: number) => number)(0); }),
      setNudgeStarted: vi.fn(),
      setInactiveNudge: vi.fn(),
      setFinishAttempted: vi.fn(),
      setPostFinishGuard: vi.fn(),
      enqueueMeme: vi.fn(),
      showError: vi.fn(),
      translate: vi.fn((key: string, opts?: Record<string, unknown>) => `${key}${opts ? JSON.stringify(opts) : ""}`),
      flushPendingMutations: vi.fn(async () => undefined),
      hasFailedMutations: vi.fn(() => false),
      resetMutations: vi.fn(),
      setStreakSnapshot: vi.fn(),
      setStreakReturnView: vi.fn(),
      pkResultMatchId: null as string | null,
    };
    const { result, rerender } = renderHook((props) => useSessionActions(props as never), { initialProps: args });
    await act(async () => {
      await result.current.handleStartSession(list);
    });
    expect(result.current.startingSession).toBe(false);
    expect(args.setActiveSession).toHaveBeenCalledWith(session);
    expect(args.setView).toHaveBeenCalledWith("session");
    act(() => result.current.handleStartFirstScheduledWorkout());
    await waitFor(() => expect(args.setView).toHaveBeenCalledWith("session"));

    const guest = { ...args, authenticated: false };
    const guestHook = renderHook(() => useSessionActions(guest as never));
    await act(async () => {
      await guestHook.result.current.handleStartSession(list);
    });
    expect(guest.goLogin).toHaveBeenCalled();

    mode = "startFail";
    await act(async () => {
      await result.current.handleStartSession(list);
    });
    expect(args.showError).toHaveBeenCalledWith("errors.startSession");

    args.hasFailedMutations.mockReturnValueOnce(true);
    await act(async () => {
      await result.current.handleFinishSession("s1");
    });
    expect(args.showError).toHaveBeenCalledWith("errors.unsavedSets");
    await act(async () => {
      await result.current.handleFinishSession("s1", [{ weight: 50, reps: null }]);
    });
    expect(args.setFinishAttempted).toHaveBeenCalledWith(true);
    await act(async () => {
      await result.current.handleFinishSession("s1", []);
    });
    mode = "ok";
    await act(async () => {
      await result.current.handleFinishSession("s1");
    });
    expect(result.current.summarySession?.id).toBe("s1");
    expect(args.setView).toHaveBeenCalledWith("summary");
    expect(args.setPostFinishGuard).toHaveBeenCalledWith(true);
    expect(args.enqueueMeme).toHaveBeenCalled();
    expect(args.setActiveSession).toHaveBeenCalledWith(null);

    act(() => result.current.handleDoneSummary());
    expect(args.setStreakReturnView).toHaveBeenCalledWith("workouts");
    expect(args.setView).toHaveBeenCalledWith("streak");
    rerender({ ...args, pkResultMatchId: "m1" });
    await act(async () => {
      await result.current.handleFinishSession("s1");
    });
    act(() => result.current.handleDoneSummary());
    expect(args.setStreakReturnView).toHaveBeenCalledWith("pk-result");
    act(() => result.current.handleBackFromSession());
    expect(args.setActiveSession).toHaveBeenCalledWith(null);
    expect(args.setView).toHaveBeenCalledWith("workouts");

    mode = "emptyResult";
    await act(async () => {
      await result.current.handleFinishSession("s1");
    });
    expect(args.setView).toHaveBeenCalledWith("workouts");
    mode = "incomplete";
    await act(async () => {
      await result.current.handleFinishSession("s1");
    });
    expect(args.showError).toHaveBeenCalledWith("Incomplete");
    mode = "finishFail";
    await act(async () => {
      await result.current.handleFinishSession("s1");
    });
    expect(args.showError).toHaveBeenCalledWith("errors.finishSession");
  });
  });
});

describe("useSessionActions (part 2)", () => {
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

const mockFetch = (handler: Handler) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useSessionActions focused branches", () => {
const list = { id: "l1", name: "Push", exercises: [] } as unknown as WorkoutList;

const session = { id: "s1", sets: [] } as unknown as Session;

type TestArgs = {
    authenticated: boolean
    goLogin: ReturnType<typeof vi.fn>
    user: unknown
    workoutLists: WorkoutList[]
    exercises: unknown
    activeSession: unknown
    activeSessionList: WorkoutList | null
    setActiveSession: ReturnType<typeof vi.fn>
    setActiveSessionList: ReturnType<typeof vi.fn>
    setView: ReturnType<typeof vi.fn>
    allSessions: unknown
    setAllSessions: ReturnType<typeof vi.fn>
    setSessionTick: ReturnType<typeof vi.fn>
    setNudgeStarted: ReturnType<typeof vi.fn>
    setInactiveNudge: ReturnType<typeof vi.fn>
    setFinishAttempted: ReturnType<typeof vi.fn>
    setPostFinishGuard: ReturnType<typeof vi.fn>
    enqueueMeme: ReturnType<typeof vi.fn>
    showError: ReturnType<typeof vi.fn>
    translate: (key: string, opts?: Record<string, unknown>) => string
    flushPendingMutations: () => Promise<void>
    hasFailedMutations: () => boolean
    resetMutations: ReturnType<typeof vi.fn>
    setStreakSnapshot: ReturnType<typeof vi.fn>
    setStreakReturnView: ReturnType<typeof vi.fn>
    pkResultMatchId: string | null
  }

const makeArgs = (overrides: Partial<TestArgs> = {}): TestArgs => ({
    authenticated: true,
    goLogin: vi.fn(),
    user: { id: "u1", gender: null, memeMode: "cats" },
    workoutLists: [list],
    exercises: null,
    activeSession: null,
    activeSessionList: null,
    setActiveSession: vi.fn(),
    setActiveSessionList: vi.fn(),
    setView: vi.fn(),
    allSessions: [] as (Session | null)[],
    setAllSessions: vi.fn(),
    setSessionTick: vi.fn(),
    setNudgeStarted: vi.fn(),
    setInactiveNudge: vi.fn(),
    setFinishAttempted: vi.fn(),
    setPostFinishGuard: vi.fn(),
    enqueueMeme: vi.fn(),
    showError: vi.fn(),
    translate: vi.fn((key: string, opts?: Record<string, unknown>) => `${key}${opts ? JSON.stringify(opts) : ""}`) as TestArgs["translate"],
    flushPendingMutations: vi.fn(async () => undefined),
    hasFailedMutations: vi.fn(() => false),
    resetMutations: vi.fn(),
    setStreakSnapshot: vi.fn(),
    setStreakReturnView: vi.fn(),
    pkResultMatchId: null as string | null,
    ...overrides,
  });

it("falls back to another scheduled workout, handles missing lists and no schedule", async () => {
    mockFetch((url, init) => {
      if (url === "/api/workoutlists/l1/sessions" && init?.method === "POST") return json(session);
      return json({}, 404);
    });
    const today = new Date().getDay();
    const otherDay = (today + 1) % 7;
    const args = makeArgs({
      user: {
        id: "u1",
        gender: null,
        memeMode: "cats",
        schedule: { mode: "fixed", weekStartsOn: 0, fixed: { [String(otherDay)]: "l1" } },
      },
    });
    const { result, rerender } = renderHook((props: TestArgs) => useSessionActions(props as never), { initialProps: args });

    await act(async () => {
      result.current.handleStartFirstScheduledWorkout();
    });
    expect(args.setActiveSession).toHaveBeenCalledWith(session);

    args.setActiveSession.mockClear();
    rerender({
      ...args,
      user: {
        id: "u1",
        gender: null,
        memeMode: "cats",
        schedule: { mode: "fixed", weekStartsOn: 0, fixed: { [String(today)]: "missing" } },
      },
    });
    act(() => result.current.handleStartFirstScheduledWorkout());
    expect(args.setActiveSession).not.toHaveBeenCalled();

    rerender({ ...args, user: null });
    act(() => result.current.handleStartFirstScheduledWorkout());
    expect(args.setActiveSession).not.toHaveBeenCalled();
  });

it("covers finish fallbacks, invalid sets, rank-up and summary filtering", async () => {
    let mode = "ok";
    mockFetch((url, init) => {
      if (url === "/api/sessions/s1/complete" && init?.method === "PUT") {
        if (mode === "emptySession") return json({ error: "No sets", code: "EMPTY_SESSION" }, 400);
        return json(updated);
      }
      if (url === "/api/workoutlists/l1/sessions" && init?.method === "POST") return json(session);
      return json({}, 404);
    });
    const active = {
      id: "s1",
      sets: [{ id: "set1", reps: 5, weight: 100, weight_unit: "kg", exercise_id: "e1" }],
    } as unknown as Session;
    const updated = {
      id: "s1",
      completedAt: "2026-01-01T10:00:00Z",
      sets: [{ id: "set1", reps: 5, weight: 100, weight_unit: "kg", exercise_id: "e1" }],
    } as unknown as Session;
    const previous = {
      id: "s0",
      sets: [{ id: "set0", reps: 5, weight: 40, weight_unit: "kg", exercise_id: "e1" }],
    } as unknown as Session;
    const args = makeArgs({ allSessions: [null, previous] as never });
    const { result, rerender } = renderHook((props: TestArgs) => useSessionActions(props as never), { initialProps: args });

    // No override and no matching active session falls back to an empty set list.
    await act(async () => {
      await result.current.handleFinishSession("s1");
    });
    expect(args.showError).toHaveBeenCalledWith("errors.noSets");

    // Active session id matches, but its sets are missing.
    rerender({ ...args, activeSession: { id: "s1", sets: null } as never });
    await act(async () => {
      await result.current.handleFinishSession("s1");
    });
    expect(args.showError).toHaveBeenCalledWith("errors.noSets");

    // A weight-only set with an id blocks finish with needsReps.
    args.showError.mockClear();
    await act(async () => {
      await result.current.handleFinishSession("s1", [{ id: "set2", weight: 50, reps: null }] as never);
    });
    expect(args.showError).toHaveBeenCalledWith('errors.needsReps{"count":1}');

    // Matching active session, null list/exercises catalog, null gender and a rank-up.
    rerender({ ...args, activeSession: active, activeSessionList: null, exercises: null });
    args.setAllSessions.mockClear();
    await act(async () => {
      await result.current.handleFinishSession("s1");
    });
    expect(args.enqueueMeme).toHaveBeenCalledTimes(2);
    expect(result.current.summarySession?.id).toBe("s1");
    const updateSessions = args.setAllSessions.mock.calls[0]?.[0] as (prev: (Session | null)[]) => Session[];
    expect(updateSessions([null, previous, updated]).map((s) => s?.id)).toEqual([undefined, "s0", "s1"]);

    // Summary completion filters the matching summary session from a list with a null entry.
    args.setStreakSnapshot.mockClear();
    act(() => result.current.handleDoneSummary());
    expect(args.setStreakSnapshot).toHaveBeenCalled();
    expect(args.setStreakReturnView).toHaveBeenCalledWith("workouts");

    // Empty-session server error shows its message.
    args.showError.mockClear();
    mode = "emptySession";
    rerender({ ...args, activeSession: active, allSessions: [] });
    await act(async () => {
      await result.current.handleFinishSession("s1");
    });
    expect(args.showError).toHaveBeenCalledWith("No sets");

    // Summary completion with no summary session uses allSessions as-is.
    act(() => result.current.handleDoneSummary());
    expect(args.setStreakSnapshot).toHaveBeenCalled();
  });
  });
});
