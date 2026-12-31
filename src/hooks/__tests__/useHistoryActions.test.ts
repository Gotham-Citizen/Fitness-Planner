import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useHistoryActions } from "../useHistoryActions";

import { PRESETS } from "../../lib/presets";

import type { Exercise, Session, WorkoutList } from "../../types/index"

describe("useHistoryActions (part 1)", () => {
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

const mockFetch = (handler: Handler) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

beforeEach(() => {
  vi.useRealTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const session = (overrides: Partial<Session> = {}) =>
  ({
    id: "s1",
    listId: "l1",
    listName: "Push",
    completedAt: "2026-01-01T10:00:00Z",
    sets: [],
    ...overrides,
  }) as unknown as Session;

const historyArgs = (overrides: Record<string, unknown> = {}) => ({
  reportPkFinish: vi.fn(async () => undefined),
  allSessions: [],
  setAllSessions: vi.fn((updater: unknown) => {
    if (typeof updater === "function") updater([{ id: "keep", listId: "keep" }, { id: "s1", listId: "l1" }]);
  }),
  setSessionTick: vi.fn((updater: unknown) => {
    if (typeof updater === "function") updater(0);
  }),
  workoutLists: [],
  exercises: [],
  saveJournalScroll: vi.fn(),
  setSelectedExercise: vi.fn(),
  setView: vi.fn(),
  setPostFinishGuard: vi.fn(),
  streakReturnView: "journal",
  setStreakSnapshot: vi.fn(),
  setStreakReturnView: vi.fn(),
  showError: vi.fn(),
  translate: vi.fn((key: string) => key),
  ...overrides,
});

describe("useHistoryActions fallbacks", () => {
it("builds summary lists from saved lists, deleted lists, catalog rows and duplicate ids", () => {
    mockFetch(() => json({}, 404));
    const dup = { id: "e1", name: "Dup" } as Exercise;
    const extra = { id: "e2", name: "Extra" } as Exercise;
    const args = historyArgs({
      workoutLists: [
        { id: "l1", name: "Push", exercises: undefined } as unknown as WorkoutList,
        { id: "l2", name: "Legs", exercises: [dup] } as unknown as WorkoutList,
      ],
      exercises: null,
      allSessions: [session()],
    });
    const { result, rerender } = renderHook((props) => useHistoryActions(props as never), {
      initialProps: args,
    });

    // Saved list without exercises, and no catalog rows.
    act(() => result.current.handleOpenJournalSession(session({ listId: "l1" })));
    expect(result.current.historySummaryList?.id).toBe("l1");
    expect(result.current.historySummaryList?.exercises).toEqual([]);

    // Missing session id and name use the synthetic all-history list.
    act(() =>
      result.current.handleOpenJournalSession(
        session({ listId: undefined, listName: undefined }),
      ),
    );
    expect(result.current.historySummaryList?.id).toBe("__all");
    expect(args.translate).toHaveBeenCalledWith("common.deletedWorkout");

    // Catalog rows merge into the saved list, skipping ids it already has.
    rerender({ ...args, exercises: [dup, extra] as never });
    act(() => result.current.handleOpenHistorySummary(session({ listId: "l2" }), "history"));
    expect(result.current.historySummaryList?.exercises.map((e) => e.id)).toEqual(["e1", "e2"]);
  });

it("sorts sessions with missing dates and shows the translated error when a failure has no message", async () => {
    mockFetch((url) => {
      if (url === "/api/sessions") {
        return json([
          session({ id: "a", completedAt: undefined }),
          session({ id: "b", completedAt: undefined }),
        ]);
      }
      return json({}, 404);
    });
    const args = historyArgs();
    const { result } = renderHook(() => useHistoryActions(args as never));
    await act(async () => {
      await result.current.handleShowAllHistory();
    });
    expect(result.current.historySessions.map((s) => s.id)).toEqual(["a", "b"]);

    mockFetch((url) => {
      if (url === "/api/sessions") return Promise.reject(null);
      return json({}, 404);
    });
    await act(async () => {
      await result.current.handleShowAllHistory();
    });
    expect(args.showError).toHaveBeenCalledWith("errors.loadSessions");
  });

it("returns to workouts after a non-journal streak page", async () => {
    mockFetch(() => json({}, 404));
    const args = historyArgs({ streakReturnView: "workouts" });
    const { result } = renderHook(() => useHistoryActions(args as never));
    await act(async () => {
      await result.current.handleDoneStreak();
    });
    expect(args.setStreakSnapshot).toHaveBeenCalledWith({ weeks: 0, totalDays: 0 });
    expect(args.setPostFinishGuard).toHaveBeenCalledWith(false);
    expect(args.setView).toHaveBeenCalledWith("workouts");
  });

it("closes the open summary on delete and returns to every origin view", async () => {
    mockFetch((url, init) => {
      if (init?.method === "DELETE" && url.startsWith("/api/sessions/")) return json({ ok: true });
      return json({}, 404);
    });
    const sessions = [
      session({ id: "s1" }),
      session({ id: "s2" }),
      session({ id: "s3" }),
      session({ id: "s4" }),
      session({ id: "s5" }),
    ];
    const args = historyArgs({ allSessions: sessions });
    const { result } = renderHook(() => useHistoryActions(args as never));

    const cases: Array<[Session, (s: Session) => void, string]> = [
      [sessions[0], (s) => result.current.handleOpenJournalSession(s), "journal"],
      [sessions[1], (s) => result.current.handleOpenPersonalRecordsSession(s), "personal-records"],
      [sessions[2], (s) => result.current.handleOpenHistorySummary(s, "workout-history"), "workout-history"],
      [sessions[3], (s) => result.current.handleOpenHistorySummary(s, "history"), "history"],
    ];
    for (const [open, openSummary, expectedView] of cases) {
      act(() => openSummary(open));
      args.setView.mockClear();
      await act(async () => {
        await result.current.handleDeleteHistorySession(open.id);
      });
      expect(args.setView).toHaveBeenCalledWith(expectedView);
      expect(result.current.historySummarySession).toBeNull();
    }

    // Deleting a different session keeps the open summary.
    act(() => result.current.handleOpenJournalSession(sessions[4]));
    await act(async () => {
      await result.current.handleDeleteHistorySession("s1");
    });
    expect(result.current.historySummarySession?.id).toBe("s5");
  });

it("ignores an early clear and runs the clear updaters once a list is set", async () => {
    const fetchFn = mockFetch((url, init) => {
      if (init?.method === "DELETE" && url.startsWith("/api/workoutlists/")) return json({ ok: true });
      return json({}, 404);
    });
    const args = historyArgs();
    const { result } = renderHook(() => useHistoryActions(args as never));
    await act(async () => {
      await result.current.handleClearHistorySessions();
    });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(args.setAllSessions).not.toHaveBeenCalled();

    act(() => result.current.handleOpenJournalSession(session({ listId: "l9" })));
    await act(async () => {
      await result.current.handleClearHistorySessions();
    });
    expect(args.setAllSessions).toHaveBeenCalled();
    expect(args.setSessionTick).toHaveBeenCalled();
    expect(result.current.historySessions).toEqual([]);
  });
  });
});

describe("useHistoryActions (part 2)", () => {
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

describe("useHistoryActions", () => {
const sessions = [
    { id: "s1", listId: "l1", listName: "Push", completedAt: "2026-01-01T10:00:00Z", sets: [] },
    { id: "s2", listId: "deleted", listName: "Old", completedAt: "2026-01-03T10:00:00Z", sets: [] },
  ] as unknown as Session[];

it("loads histories, opens summaries and manages streaks", async () => {
    let failClear = false;
    let failDelete = false;
    mockFetch((url, init) => {
      if (url === "/api/workoutlists/l1/sessions" && !init?.method) return json([sessions[0]]);
      if (url === "/api/workoutlists/l1/sessions" && init?.method === "DELETE") {
        return failClear ? json({ error: "Clear failed" }, 500) : json({ ok: true });
      }
      if (url === "/api/sessions" && !init?.method) return json(sessions);
      if (url === "/api/sessions/s1" && init?.method === "DELETE") {
        return failDelete ? json({ error: "Delete failed" }, 500) : json({ ok: true });
      }
      return json({}, 404);
    });
    const allSessions = [...sessions];
    const setAllSessions = vi.fn();
    const args = {
      reportPkFinish: vi.fn(async () => undefined),
      allSessions,
      setAllSessions,
      setSessionTick: vi.fn(),
      workoutLists: [list],
      exercises: catalog,
      saveJournalScroll: vi.fn(),
      setSelectedExercise: vi.fn(),
      setView: vi.fn(),
      setPostFinishGuard: vi.fn(),
      streakReturnView: "journal",
      setStreakSnapshot: vi.fn(),
      setStreakReturnView: vi.fn(),
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
    };
    const { result, rerender } = renderHook((props) => useHistoryActions(props as never), { initialProps: args });
    await act(async () => {
      await result.current.handleShowHistory(list);
    });
    expect(result.current.historySessions).toEqual([sessions[0]]);
    expect(result.current.historyList).toEqual(list);
    expect(args.setView).toHaveBeenCalledWith("history");

    await act(async () => {
      await result.current.handleShowAllHistory();
    });
    expect(result.current.historySessions.map((s) => s.id)).toEqual(["s2", "s1"]);
    expect(args.saveJournalScroll).toHaveBeenCalled();
    expect(args.setView).toHaveBeenCalledWith("workout-history");

    act(() => result.current.handleOpenJournalSession(sessions[0]));
    expect(result.current.historySummarySession).toEqual(sessions[0]);
    expect(result.current.historyReturnView).toBe("journal");
    expect(args.setView).toHaveBeenCalledWith("history-summary");
    act(() => result.current.handleOpenJournalSession(sessions[1]));
    expect(result.current.historySummaryList?.name).toBe("Old");

    act(() => result.current.handleOpenPersonalRecords());
    expect(args.setSelectedExercise).toHaveBeenCalledWith(null);
    expect(args.setView).toHaveBeenCalledWith("personal-records");

    act(() => result.current.handleOpenStreak());
    expect(args.setStreakReturnView).toHaveBeenCalledWith("journal");
    expect(args.setView).toHaveBeenCalledWith("streak");
    await act(async () => {
      await result.current.handleDoneStreak();
    });
    expect(args.setStreakSnapshot).toHaveBeenCalledWith({ weeks: 0, totalDays: 0 });
    expect(args.setView).toHaveBeenCalledWith("journal");

    rerender({ ...args, streakReturnView: "pk-result" });
    await act(async () => {
      await result.current.handleDoneStreak();
    });
    expect(args.reportPkFinish).toHaveBeenCalled();
    expect(args.setView).toHaveBeenCalledWith("pk-result");
    args.reportPkFinish.mockRejectedValueOnce(new Error("Failed"));
    await act(async () => {
      await result.current.handleDoneStreak();
    });
    expect(args.showError).toHaveBeenCalledWith("pk.finishError");
    expect(args.setPostFinishGuard).toHaveBeenCalledWith(false);

    act(() => result.current.handleOpenPersonalRecordsSession(sessions[0]));
    expect(result.current.historyReturnView).toBe("personal-records");
    act(() => result.current.handleOpenHistorySummary(sessions[0], "history"));
    expect(result.current.historyReturnView).toBe("history");
    act(() => result.current.handleBackFromHistorySummary());
    expect(args.setView).toHaveBeenCalledWith("history");
    act(() => result.current.handleOpenHistorySummary(sessions[0], "journal"));
    act(() => result.current.handleBackFromHistorySummary());
    expect(args.setView).toHaveBeenCalledWith("journal");
    act(() => result.current.handleOpenHistorySummary(sessions[0], "personal-records"));
    act(() => result.current.handleBackFromHistorySummary());
    expect(args.setView).toHaveBeenCalledWith("personal-records");
    act(() => result.current.handleOpenHistorySummary(sessions[0], "workout-history"));
    act(() => result.current.handleBackFromHistorySummary());
    expect(args.setView).toHaveBeenCalledWith("workout-history");

    await act(async () => {
      await result.current.handleDeleteHistorySession("s1");
    });
    expect(setAllSessions).toHaveBeenCalled();
    expect(args.setSessionTick).toHaveBeenCalled();
    failDelete = true;
    await act(async () => {
      await result.current.handleDeleteHistorySession("s1");
    });
    expect(args.showError).toHaveBeenCalledWith("errors.deleteSession");

    await act(async () => {
      await result.current.handleClearHistorySessions();
    });
    expect(args.setSessionTick).toHaveBeenCalled();
    failClear = true;
    await act(async () => {
      await result.current.handleClearHistorySessions();
    });
    expect(args.showError).toHaveBeenCalledWith("errors.clearSessions");
    act(() => result.current.handleBackFromHistory());
    expect(result.current.historySessions).toEqual([]);
    expect(result.current.historyList).toBeNull();
  });

it("handles history failures and missing list", async () => {
    mockFetch(() => json({ error: "Down" }, 500));
    const args = {
      allSessions: sessions,
      setAllSessions: vi.fn(),
      setSessionTick: vi.fn(),
      workoutLists: [],
      exercises: [],
      saveJournalScroll: vi.fn(),
      setSelectedExercise: vi.fn(),
      setView: vi.fn(),
      setPostFinishGuard: vi.fn(),
      streakReturnView: "workouts",
      setStreakSnapshot: vi.fn(),
      setStreakReturnView: vi.fn(),
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
    };
    const { result } = renderHook(() => useHistoryActions(args as never));
    await act(async () => {
      await result.current.handleShowHistory(list);
      await result.current.handleShowAllHistory();
    });
    expect(args.showError).toHaveBeenCalled();
    await act(async () => {
      await result.current.handleClearHistorySessions();
    });
  });
  });
});
