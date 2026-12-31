import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSessionData } from "../useSessionData";

import i18n from "../../utils/i18n";

vi.mock("../../components/atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
  HoldToDeleteButton: ({
    onConfirm,
    disabled,
    children,
  }: {
    onConfirm?: () => unknown;
    disabled?: boolean;
    children?: React.ReactNode;
  }) => (
    <button type="button" disabled={disabled} onClick={() => { void onConfirm?.(); }}>
      {children}
    </button>
  ),
}));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const mockFetch = (handler: (url: string, init?: RequestInit) => Response | Promise<Response>) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    media: "",
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (i18n.language !== "en") await i18n.changeLanguage("en");
});

describe("useSessionData extra branches", () => {
it("covers nudge cache, cancellation, empty lists and optional recovery", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-12-22T12:00:00Z"));
    const oldSessions = [
      { id: "old", listId: "l1", completedAt: "2025-01-01T10:00:00Z", sets: [] },
    ];
    const recentSessions = [
      { id: "new", listId: "l1", completedAt: "2026-12-21T10:00:00Z", sets: [] },
    ];
    const list = { id: "l1", name: "Push", exercises: [] };
    let fetchMode: "old" | "recent" | "fail" = "old";
    mockFetch((url) => {
      if (url === "/api/sessions") {
        if (fetchMode === "fail") return json({ error: "Down" }, 500);
        return json(fetchMode === "old" ? oldSessions : recentSessions);
      }
      return json({}, 404);
    });
    const base = {
      authenticated: true,
      authLoaded: true,
      view: "home",
      exercises: null,
      workoutLists: [list],
      hierarchy: [],
      viewedTargets: [],
      journalFilterListId: "all",
      finishAttempted: true,
      activeSession: null,
      recentRequested: false,
    } as never;

    const first = renderHook((props: Record<string, unknown>) => useSessionData({ ...(base as object), ...props } as never), {
      initialProps: { user: { id: "u1", memeMode: "cat" } },
    });
    await waitFor(() => expect(first.result.current.inactiveNudge).not.toBeNull());
    expect(first.result.current.recovery).toEqual([]);
    expect(first.result.current.invalidFinishIds).toEqual([]);

    const second = renderHook((props: Record<string, unknown>) => useSessionData({ ...(base as object), ...props } as never), {
      initialProps: { user: { id: "u1", memeMode: "cat" } },
    });
    expect(second.result.current.inactiveNudge).not.toBeNull();
    second.unmount();

    const third = renderHook((props: Record<string, unknown>) => useSessionData({ ...(base as object), ...props } as never), {
      initialProps: { user: { id: "u2", memeMode: "cat" } },
    });
    await waitFor(() => expect(third.result.current.inactiveNudge).not.toBeNull());
    fetchMode = "recent";
    act(() => third.result.current.setSessionTick((n: number) => n + 1));
    await waitFor(() => expect(third.result.current.inactiveNudge).toBeNull());
    third.unmount();

    first.unmount();
    fetchMode = "old";
    const nullUser = renderHook((props: Record<string, unknown>) => useSessionData({ ...(base as object), ...props } as never), {
      initialProps: { user: null },
    });
    await waitFor(() => expect(nullUser.result.current.inactiveNudge).not.toBeNull());
    nullUser.unmount();
    const anonHome = renderHook(() => useSessionData({
      ...(base as object),
      authenticated: false,
      user: { id: "u1" },
    } as never));
    expect(anonHome.result.current.inactiveNudge).toBeNull();
    anonHome.unmount();

    fetchMode = "fail";
    const emptyLists = renderHook(() => useSessionData({
      ...(base as object),
      view: "workouts",
      workoutLists: [],
      user: { id: "u1" },
    } as never));
    await waitFor(() => expect(emptyLists.result.current.recoveryLoading).toBe(false));
    await act(async () => { await Promise.resolve(); });
    expect(emptyLists.result.current.allSessions).toEqual([]);
    emptyLists.unmount();

    fetchMode = "old";
    let resolvePending: ((r: Response) => void) | null = null;
    mockFetch((url) => {
      if (url === "/api/sessions") {
        return new Promise<Response>((resolve) => { resolvePending = resolve; });
      }
      return json({}, 404);
    });
    const cancelled = renderHook(() => useSessionData({
      ...(base as object),
      user: { id: "u9", memeMode: "cat" },
    } as never));
    cancelled.unmount();
    await act(async () => {
      resolvePending?.(json(oldSessions));
      await Promise.resolve();
    });

    const both = renderHook(() => useSessionData({
      ...(base as object),
      authenticated: false,
      finishAttempted: true,
      activeSession: { id: "s", sets: [{ id: "bad", reps: null, weight: 50 }] },
      user: { id: "u1" },
    } as never));
    expect(both.result.current.invalidFinishIds).toEqual(["bad"]);
    both.unmount();
  });

it("tracks session nudge state and journal loading flags", async () => {
    mockFetch((url) => (url === "/api/sessions" ? json([]) : json({}, 404)));
    const base = {
      authenticated: true,
      authLoaded: true,
      view: "session",
      user: { id: "u1" },
      exercises: [] as never,
      workoutLists: [{ id: "l1", name: "Push", exercises: [] }],
      hierarchy: [],
      viewedTargets: [],
      journalFilterListId: "all",
      finishAttempted: false,
      activeSession: null,
      recentRequested: false,
    };
    const session = renderHook(() => useSessionData(base as never));
    act(() => session.result.current.setNudgeStarted(true));
    expect(session.result.current.nudgeStarted).toBe(true);
    session.unmount();

    const journal = renderHook(() => useSessionData({ ...base, view: "journal" } as never));
    expect(journal.result.current.journalLoading).toBe(true);
    await waitFor(() => expect(journal.result.current.journalLoading).toBe(false));
    journal.unmount();

    const emptyJournal = renderHook(() => useSessionData({ ...base, view: "journal", workoutLists: [] } as never));
    expect(emptyJournal.result.current.journalLoading).toBe(false);
    emptyJournal.unmount();
  });

it("ignores a recovery fetch that resolves after unmount", async () => {
    let resolveSessions: ((response: Response) => void) | null = null;
    mockFetch((url) => {
      if (url === "/api/sessions") {
        return new Promise<Response>((resolve) => { resolveSessions = resolve; });
      }
      return json({}, 404);
    });
    const hook = renderHook(() => useSessionData({
      authenticated: true,
      authLoaded: true,
      view: "workouts",
      user: { id: "u1" },
      exercises: null,
      workoutLists: [{ id: "l1", name: "Push", exercises: [] }],
      hierarchy: [],
      viewedTargets: [],
      journalFilterListId: "all",
      finishAttempted: false,
      activeSession: null,
      recentRequested: false,
    } as never));
    hook.unmount();
    await act(async () => {
      resolveSessions?.(json([]));
      await Promise.resolve();
    });
  });
  });
