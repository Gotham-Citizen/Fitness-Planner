import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSessionMutations } from "../useSessionMutations";

import type { Session } from "../../types/workout";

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

describe("useSessionMutations", () => {
it("serializes set mutations and tracks failures", async () => {
    let fail = false;
    mockFetch((url, init) => {
      if (url.includes("/sets") && init?.method && fail) return json({ error: "Down" }, 500);
      if (url === "/api/sessions/s1/sets" && init?.method === "POST") return json({ id: "s1", sets: [{ id: "set1" }] });
      if (url === "/api/sessions/s1/sets/set1" && init?.method === "PUT") return json({ id: "s1", sets: [{ id: "set1" }] });
      if (url === "/api/sessions/s1/sets/set1" && init?.method === "DELETE") return json({ id: "s1", sets: [] });
      return json({}, 404);
    });
    const active = { id: "s1", sets: [{ id: "set1", reps: 5, weight: 50, weight_unit: "kg" }] } as unknown as Session;
    const args = {
      setActiveSession: vi.fn(),
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
      effortScale: "rir",
    };
    const { result } = renderHook(() => useSessionMutations(args as never));
    await act(async () => {
      await result.current.handleLogSet("s1", "ex1", 1, 5, 50, "kg", 2, "rpe");
      await result.current.handleUpdateSet("s1", "set1", { reps: 6, weight: 55, weightUnit: "lbs", rir: 1, scale: "off" });
      await result.current.handleUpdateSet("s1", "set1", { reps: null, effortScale: "rpe" });
      await result.current.handleDeleteSet("s1", "set1");
    });
    expect(args.setActiveSession).toHaveBeenCalled();
    // The log call adds a row optimistically too, so pick the updater that
    // patches set1 rather than the first function in the list.
    const updaters = args.setActiveSession.mock.calls
      .map((call) => call[0])
      .filter((arg) => typeof arg === "function") as ((prev: Session | null) => Session | null)[];
    const optimistic = updaters.find((update) => update(active)?.sets[0]?.reps === 6);
    expect(optimistic).toBeDefined();
    expect(optimistic?.(active)?.sets[0].reps).toBe(6);
    expect(optimistic?.({ ...active, id: "other" } as Session)?.id).toBe("other");
    expect(result.current.hasFailedMutations()).toBe(false);
    await result.current.flushPendingMutations();

    fail = true;
    await act(async () => {
      await result.current.handleLogSet("s1", "ex1", 2, 5, 50, "kg");
    });
    expect(result.current.hasFailedMutations()).toBe(true);
    expect(args.showError).toHaveBeenCalledWith("errors.logSet");
    await result.current.flushPendingMutations();
    act(() => result.current.resetMutations());
    expect(result.current.hasFailedMutations()).toBe(false);
  });

it("restores a failed delete at its original position", async () => {
    mockFetch((url, init) => {
      if (url === "/api/sessions/s1/sets/set-b" && init?.method === "DELETE") {
        return json({ error: "Down" }, 500);
      }
      return json({}, 404);
    });
    const active = {
      id: "s1",
      sets: [{ id: "set-a" }, { id: "set-b" }, { id: "set-c" }],
    } as unknown as Session;
    const args = {
      activeSession: active,
      setActiveSession: vi.fn(),
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
      effortScale: "rir",
    };
    const { result } = renderHook(() => useSessionMutations(args as never));

    await act(async () => {
      expect(await result.current.handleDeleteSet("s1", "set-b")).toBeNull();
    });

    // Replay the updaters in order against the optimistic result.
    let state: Session | null = active;
    for (const [update] of args.setActiveSession.mock.calls) {
      if (typeof update === "function") state = update(state);
    }
    expect(state?.sets.map((s) => s.id)).toEqual(["set-a", "set-b", "set-c"]);
    expect(args.showError).toHaveBeenCalledWith("errors.deleteSet");
  });

it("skips the failed-delete restore after the session changes", async () => {
    let finish: ((response: Response) => void) | null = null;
    mockFetch((url, init) => {
      if (url === "/api/sessions/s1/sets/set-b" && init?.method === "DELETE") {
        return new Promise<Response>((resolve) => {
          finish = resolve;
        });
      }
      return json({}, 404);
    });
    const active = {
      id: "s1",
      sets: [{ id: "set-a" }, { id: "set-b" }, { id: "set-c" }],
    } as unknown as Session;
    const other = {
      id: "s2",
      sets: [{ id: "set-x" }],
    } as unknown as Session;
    const args = {
      activeSession: active,
      setActiveSession: vi.fn(),
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
      effortScale: "rir",
    };
    const { result, rerender } = renderHook(
      ({ activeSession }: { activeSession: Session }) => useSessionMutations({ ...args, activeSession } as never),
      { initialProps: { activeSession: active } },
    );

    let pending: Promise<Session | null> | null = null;
    act(() => {
      pending = result.current.handleDeleteSet("s1", "set-b");
    });
    await waitFor(() => expect(finish).not.toBeNull());
    rerender({ activeSession: other });
    await act(async () => {
      finish?.(json({ error: "Down" }, 500));
      await pending;
    });

    // The last updater is the failed-delete restore. It must leave s2 alone.
    const updaters = args.setActiveSession.mock.calls
      .map((call) => call[0])
      .filter((arg) => typeof arg === "function") as ((prev: Session | null) => Session | null)[];
    const restore = updaters[updaters.length - 1];
    expect(restore(other)).toBe(other);
    const removedS1 = { ...active, sets: active.sets.filter((s) => s.id !== "set-b") } as Session;
    expect(restore(removedS1)?.sets.map((s) => s.id)).toEqual(["set-a", "set-b", "set-c"]);
  });

it("rolls back a failed RIR edit and keeps the newest concurrent tap", async () => {
    let calls = 0;
    mockFetch((url, init) => {
      if (url === "/api/sessions/s1/sets/set1" && init?.method === "PUT") {
        calls += 1;
        if (calls <= 2) return json({ error: "Down" }, 500);
        return json({ id: "s1", sets: [{ id: "set1", reps: 5, weight: 50, weight_unit: "kg", rir: 3, effort_scale: "rpe" }] });
      }
      return json({}, 404);
    });
    const active = {
      id: "s1",
      sets: [{ id: "set1", reps: 5, weight: 50, weight_unit: "kg", rir: 2, effort_scale: "rir" }],
    } as unknown as Session;
    let state: Session | null = active;
    const seen: (number | null)[] = [];
    const args = {
      activeSession: active,
      setActiveSession: vi.fn((update: unknown) => {
        state = typeof update === "function" ? (update as (prev: Session | null) => Session | null)(state) : update as Session;
        seen.push(state?.sets[0]?.rir ?? null);
      }),
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
      effortScale: "rir",
    };
    const { result } = renderHook(() => useSessionMutations(args as never));

    await act(async () => {
      await result.current.handleUpdateSet("s1", "set1", { rir: 1, effortScale: "rpe" });
    });
    expect(state?.sets[0].rir).toBe(2);
    expect(state?.sets[0].effort_scale).toBe("rir");

    seen.length = 0;
    await act(async () => {
      const first = result.current.handleUpdateSet("s1", "set1", { rir: 1, effortScale: "rpe" });
      const second = result.current.handleUpdateSet("s1", "set1", { rir: 3, effortScale: "rpe" });
      await Promise.all([first, second]);
    });
    expect(seen).not.toContain(2);
    expect(state?.sets[0].rir).toBe(3);
  });

it("covers log defaults, scale-off handling, stale successes and failed rows", async () => {
    const args = {
      setActiveSession: vi.fn(),
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
    };
    let mode = "ok";
    let logCount = 0;
    const fetchFn = mockFetch((url, init) => {
      if (url === "/api/sessions/s1/sets" && init?.method === "POST") {
        logCount += 1;
        if (mode === "fail") return json({ error: "Down" }, 500);
        return json({ id: "s1", sets: [], tag: `call-${logCount}` });
      }
      return json({}, 404);
    });
    const lastBody = () => JSON.parse(String(fetchFn.mock.calls.at(-1)?.[1]?.body));
    const hooks = renderHook(() => useSessionMutations(args as never));
    const { result } = hooks;

    // No scale and no effortScale: falls back to rir.
    await act(async () => {
      await result.current.handleLogSet("s1", "ex1", 1, 5, 50, "kg");
    });
    expect(lastBody().effortScale).toBe("rir");

    // Explicit "off" scale sends no effortScale.
    await act(async () => {
      await result.current.handleLogSet("s1", "ex1", 2, 5, 50, "kg", null, "off");
    });
    expect(lastBody().effortScale).toBeUndefined();

    // effortScale "off" keeps rir on the row and sends no effortScale.
    const offArgs = { ...args, effortScale: "off" as const };
    const offHook = renderHook(() => useSessionMutations(offArgs as never));
    await act(async () => {
      await offHook.result.current.handleLogSet("s1", "ex1", 3, 5, 50, "kg");
    });
    expect(lastBody().effortScale).toBeUndefined();

    // Optimistic updaters handle a missing row list and another session.
    const logUpdaters = args.setActiveSession.mock.calls
      .map((call) => call[0])
      .filter((arg) => typeof arg === "function") as ((prev: Session | null) => Session | null)[];
    const first = logUpdaters[0];
    expect(first(null)).toBeNull();
    const other = { id: "s2", sets: [] } as unknown as Session;
    expect(first(other)).toBe(other);
    const filled = first({ id: "s1" } as unknown as Session);
    expect(filled?.sets).toHaveLength(1);
    expect(filled?.sets[0].effort_scale).toBe("rir");
    expect(filled?.sets[0].effortScale).toBe("rir");

    // Two concurrent logs: only the newest response replaces the session.
    args.setActiveSession.mockClear();
    await act(async () => {
      const a = result.current.handleLogSet("s1", "ex1", 4, 5, 50, "kg");
      const b = result.current.handleLogSet("s1", "ex1", 5, 5, 50, "kg");
      await Promise.all([a, b]);
    });
    const assignments = args.setActiveSession.mock.calls
      .map((call) => call[0])
      .filter((arg) => typeof arg !== "function") as Session[];
    const tags = assignments.map((s) => (s as unknown as { tag?: string }).tag);
    expect(tags).not.toContain("call-4");
    expect(tags[tags.length - 1]).toBe("call-5");

    // A failed log removes the optimistic temp row.
    mode = "fail";
    args.setActiveSession.mockClear();
    await act(async () => {
      await result.current.handleLogSet("s1", "ex1", 6, 5, 50, "kg");
    });
    expect(args.showError).toHaveBeenCalledWith("errors.logSet");
    const failureUpdaters = args.setActiveSession.mock.calls
      .map((call) => call[0])
      .filter((arg) => typeof arg === "function") as ((prev: Session | null) => Session | null)[];
    const optimistic = failureUpdaters[0];
    const removal = failureUpdaters[failureUpdaters.length - 1];
    const withTemp = optimistic({ id: "s1" } as unknown as Session);
    const tempId = withTemp?.sets[0].id;
    expect(removal(null)).toBeNull();
    expect(removal({ id: "s1", sets: [{ id: "other" }] } as unknown as Session)?.sets).toHaveLength(1);
    expect(removal(withTemp)?.sets.some((s) => s.id === tempId)).toBe(false);
    expect(removal({ id: "s1" } as unknown as Session)?.sets).toEqual([]);
  });

it("covers update concurrency baselines, missing rows and delete restore guards", async () => {
    let puts = 0;
    let putMode = "ok";
    let deleteMode = "fail";
    mockFetch((url, init) => {
      if (url === "/api/sessions/s1/sets/set1" && init?.method === "PUT") {
        puts += 1;
        if (putMode === "fail") return json({ error: "Down" }, 500);
        if (putMode === "noset") return json({ id: "s1", sets: [] });
        return json({ id: "s1", sets: [{ id: "set1", reps: 7, weight: 60, rir: 3 }] });
      }
      if (url === "/api/sessions/s1/sets/set-b" && init?.method === "DELETE") {
        if (deleteMode === "ok") return json({ id: "s1", sets: [] });
        return json({ error: "Down" }, 500);
      }
      return json({}, 404);
    });
    const active = {
      id: "s1",
      sets: [{ id: "set1", reps: 5, weight: 50, weight_unit: "kg", rir: 2 }, { id: "set-b" }],
    } as unknown as Session;
    let state: Session | null = active;
    const args = {
      activeSession: active,
      setActiveSession: vi.fn((update: unknown) => {
        state = typeof update === "function" ? (update as (prev: Session | null) => Session | null)(state) : update as Session;
      }),
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
      effortScale: "rir",
    };
    const { result } = renderHook(() => useSessionMutations(args as never));

    // Weight null and scale "off" patch only the weight.
    await act(async () => {
      await result.current.handleUpdateSet("s1", "set1", { weight: null, scale: "off" });
    });
    const updateCalls = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.filter(
      (call) => String(call[0]).endsWith("/sets/set1") && (call[1] as RequestInit | undefined)?.method === "PUT",
    );
    const lastPutBody = JSON.parse(String((updateCalls.at(-1)?.[1] as RequestInit | undefined)?.body));
    expect(lastPutBody.weight).toBeNull();
    expect(lastPutBody.effortScale).toBeUndefined();

    // Updaters tolerate another session, a missing set list and an unknown set id.
    const updaters = args.setActiveSession.mock.calls
      .map((call) => call[0])
      .filter((arg) => typeof arg === "function") as ((prev: Session | null) => Session | null)[];
    const optimistic = updaters[0];
    expect(optimistic(null)).toBeNull();
    const other = { id: "s2", sets: [] } as unknown as Session;
    expect(optimistic(other)).toBe(other);
    expect(optimistic({ id: "s1" } as unknown as Session)?.sets).toEqual([]);
    expect(optimistic({ id: "s1", sets: [{ id: "other" }] } as unknown as Session)?.sets[0]).toEqual({ id: "other" });

    // A failed edit for an unknown set has no baseline to roll back.
    putMode = "fail";
    await act(async () => {
      await result.current.handleUpdateSet("s1", "ghost", { rir: 1 });
    });
    expect(result.current.hasFailedMutations()).toBe(true);
    act(() => result.current.resetMutations());

    // Concurrent updates: first save lands while a newer edit is pending and
    // its response lacks the edited row.
    putMode = "noset";
    puts = 0;
    await act(async () => {
      const first = result.current.handleUpdateSet("s1", "set1", { rir: 1 });
      const second = result.current.handleUpdateSet("s1", "set1", { rir: 3 });
      await Promise.all([first, second]);
    });
    expect(puts).toBe(2);

    // Concurrent updates with a saved row advance the rollback baseline.
    putMode = "ok";
    state = { ...active } as Session;
    await act(async () => {
      const first = result.current.handleUpdateSet("s1", "set1", { rir: 1 });
      const second = result.current.handleUpdateSet("s1", "set1", { rir: 4 });
      await Promise.all([first, second]);
    });
    expect(puts).toBe(4);

    // A normal rollout failure restores the baseline, even onto another session.
    putMode = "fail";
    await act(async () => {
      await result.current.handleUpdateSet("s1", "set1", { rir: 5 });
    });
    const lastUpdaters = args.setActiveSession.mock.calls
      .map((call) => call[0])
      .filter((arg) => typeof arg === "function") as ((prev: Session | null) => Session | null)[];
    const rollback = lastUpdaters[lastUpdaters.length - 1];
    expect(rollback({ id: "s2", sets: [] } as unknown as Session)?.id).toBe("s2");
    expect(rollback({ id: "s1", sets: [{ id: "a" }, { id: "set1", reps: 9 }] } as unknown as Session)?.sets[1]).toEqual(
      expect.objectContaining({ reps: 9 }),
    );
    expect(rollback({ id: "s1" } as unknown as Session)?.sets).toEqual([]);

    // Pending ids cannot be deleted.
    await act(async () => {
      await expect(result.current.handleDeleteSet("s1", "pending-1")).resolves.toBeNull();
    });

    // Delete updaters cover missing rows and missing set lists.
    args.setActiveSession.mockClear();
    await act(async () => {
      await result.current.handleDeleteSet("s1", "set-b");
    });
    const deleteUpdaters = args.setActiveSession.mock.calls
      .map((call) => call[0])
      .filter((arg) => typeof arg === "function") as ((prev: Session | null) => Session | null)[];
    const remove = deleteUpdaters[0];
    expect(remove(null)).toBeNull();
    expect(remove({ id: "s2", sets: [] } as unknown as Session)?.id).toBe("s2");
    expect(remove({ id: "s1" } as unknown as Session)?.sets).toBeUndefined();
    expect(remove({ id: "s1", sets: [{ id: "other" }] } as unknown as Session)?.sets).toHaveLength(1);
    expect(remove({ id: "s1", sets: [{ id: "set-b" }] } as unknown as Session)?.sets).toEqual([]);
    const restore = deleteUpdaters[deleteUpdaters.length - 1];
    const restoredState = { id: "s1", sets: [{ id: "other" }] } as unknown as Session;
    expect(restore({ id: "s1" } as unknown as Session)?.sets).toHaveLength(1);
    expect(restore({ id: "s1", sets: [{ id: "set-b" }, { id: "other" }] } as unknown as Session)?.sets).toHaveLength(2);
    expect(restore(restoredState)?.sets.map((s) => s.id)).toEqual(["other", "set-b"]);

    // Deleting a missing set with a failed response skips the restore.
    deleteMode = "fail";
    args.setActiveSession.mockClear();
    await act(async () => {
      await result.current.handleDeleteSet("s1", "never-there");
    });
  });

it("handles an update resolving after reset and a delete without sets", async () => {
    let finishPut: ((response: Response) => void) | null = null;
    mockFetch((url, init) => {
      if (url === "/api/sessions/s1/sets/set1" && init?.method === "PUT") {
        return new Promise<Response>((resolve) => { finishPut = resolve; });
      }
      if (url === "/api/sessions/s1/sets/set2" && init?.method === "DELETE") {
        return json({ id: "s1", sets: [] });
      }
      return json({}, 404);
    });
    const active = { id: "s1", sets: [{ id: "set1" }] } as unknown as Session;
    const args = {
      activeSession: active,
      setActiveSession: vi.fn(),
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
    };
    const { result } = renderHook(() => useSessionMutations(args as never));
    let pending: Promise<Session | null> | null = null;
    act(() => { pending = result.current.handleUpdateSet("s1", "set1", { reps: 6 }); });
    act(() => result.current.resetMutations());
    await waitFor(() => expect(finishPut).not.toBeNull());
    await act(async () => {
      finishPut?.(json({ id: "s1", sets: [{ id: "set1", reps: 6 }] }));
      await pending;
    });

    const noSets = renderHook(() => useSessionMutations({
      ...args,
      activeSession: { id: "s1" } as Session,
    } as never));
    await act(async () => {
      await noSets.result.current.handleDeleteSet("s1", "set2");
    });
  });
  });
