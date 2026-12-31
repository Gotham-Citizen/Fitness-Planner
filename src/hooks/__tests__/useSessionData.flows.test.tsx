import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useSessionData } from "../useSessionData";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const list = { id: "l1", name: "Push", exercises: [] };

const base = {
  authenticated: true,
  authLoaded: true,
  view: "workouts",
  user: { id: "u1", memeMode: "cat" },
  exercises: [{ id: "e1" }],
  workoutLists: [list],
  hierarchy: [],
  viewedTargets: [],
  journalFilterListId: "all",
  finishAttempted: false,
  activeSession: null,
  recentRequested: false,
};

const baseArgs = base as unknown as Parameters<typeof useSessionData>[0];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useSessionData flows", () => {
  it("returns no sessions without auth on the recent path", async () => {
    const fetchFn = vi.fn();
    vi.stubGlobal("fetch", fetchFn);
    const { result } = renderHook(() => useSessionData({
      ...baseArgs,
      authenticated: false,
      view: "home",
      recentRequested: true,
    }));
    expect(result.current.recentLoading).toBe(true);
    await act(async () => { await Promise.resolve(); });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(result.current.allSessions).toEqual([]);
    expect(result.current.recentLoading).toBe(false);
  });

  it("falls back to per-list sessions when the bulk call fails", async () => {
    const fetchFn = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "/api/sessions") return json({ error: "gone" }, 500);
      if (url === "/api/workoutlists/l1/sessions") return json([{ id: "s1", listId: "l1", sets: [] }]);
      return json({ error: "gone" }, 500);
    });
    vi.stubGlobal("fetch", fetchFn);
    const { result } = renderHook(() => useSessionData({
      ...baseArgs,
      workoutLists: [list, { id: "l2", name: "Pull", exercises: [] }],
    }));
    await waitFor(() => expect(result.current.allSessions.length).toBe(1));
    expect(result.current.allSessions[0].id).toBe("s1");
  });

  it("loads recent sessions lazily and reads live and filtered feeds", async () => {
    let resolveSessions: ((r: Response) => void) | null = null;
    const fetchFn = vi.fn<typeof fetch>(() => new Promise<Response>((resolve) => { resolveSessions = resolve; }));
    vi.stubGlobal("fetch", fetchFn);
    const hook = renderHook((props: Record<string, unknown>) => useSessionData({ ...baseArgs, ...props }), {
      initialProps: { recentRequested: false, journalFilterListId: "all" },
    });
    expect(hook.result.current.recentLoading).toBe(false);

    hook.rerender({ recentRequested: true, journalFilterListId: "all" });
    expect(hook.result.current.recentLoading).toBe(true);
    await act(async () => {
      resolveSessions?.(json([
        { id: "s1", listId: "l1", sets: [] },
        { id: "s2", listId: "deleted", sets: [] },
        { id: "s3", sets: [] },
      ]));
      await Promise.resolve();
    });
    await waitFor(() => expect(hook.result.current.allSessions.length).toBe(3));
    expect(hook.result.current.liveSessions.map((s) => s.id)).toEqual(["s1", "s3"]);
    expect(hook.result.current.journalSessions.length).toBe(3);

    hook.rerender({ recentRequested: true, journalFilterListId: "l1" });
    expect(hook.result.current.journalSessions.map((s) => s.id)).toEqual(["s1"]);
    expect(hook.result.current.recentLoading).toBe(false);

    act(() => hook.result.current.resetNudge());
    expect(hook.result.current.nudgeStarted).toBe(false);
  });

  it("cancels a pending recent load on unmount", async () => {
    let resolveSessions: ((r: Response) => void) | null = null;
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(() => new Promise<Response>((resolve) => { resolveSessions = resolve; })));
    const hook = renderHook(() => useSessionData({ ...baseArgs, recentRequested: true }));
    hook.unmount();
    await act(async () => {
      resolveSessions?.(json([{ id: "s1", sets: [] }]));
      await Promise.resolve();
    });
  });
});
