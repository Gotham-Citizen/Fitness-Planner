import { useState } from "react";

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useListExercises } from "../useListExercises";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const ex = (id: string) => ({ id, name: `Ex ${id}` }) as never;

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response> | undefined;

const mockFetch = (handler: Handler) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => {
    const res = await handler(String(input), init);
    if (res) return res;
    return json({ error: "not found" }, 404);
  });
  vi.stubGlobal("fetch", fn);
  return fn;
};

const defaultLists = () => [
  { id: "l1", name: "Push", exercises: [ex("e1"), ex("e2")] },
  { id: "l2", name: "Pull", exercises: [] },
];

const setup = (overrides: {
  authenticated?: boolean;
  lists?: ReturnType<typeof defaultLists>;
} = {}) => {
  const spies = {
    replaceList: vi.fn(),
    goLogin: vi.fn(),
    showError: vi.fn(),
    openPlannerExercises: vi.fn(),
  };
  const hook = renderHook(() => {
    const [workoutLists, setWorkoutLists] = useState(overrides.lists ?? defaultLists());
    const [saveTarget, setSaveTarget] = useState<{ id: string; name: string } | null>(null);
    const [selectedExercise, setSelectedExercise] = useState<{ id: string; name: string } | null>(null);
    const [view, setView] = useState("workouts");
    const [editingListId, setEditingListId] = useState<string | null>(null);
    const replaceList = (list: { id: string }) => {
      spies.replaceList(list);
      setWorkoutLists((prev) => prev.map((l) => (l.id === list.id ? (list as never) : l)));
    };
    const flow = useListExercises({
      authenticated: overrides.authenticated ?? true,
      goLogin: spies.goLogin,
      workoutLists: workoutLists as never,
      setWorkoutLists: setWorkoutLists as never,
      replaceList,
      saveTarget: saveTarget as never,
      setSaveTarget: setSaveTarget as never,
      selectedExercise: selectedExercise as never,
      setSelectedExercise: setSelectedExercise as never,
      showError: spies.showError,
      translate: (key: string) => key,
      setView,
      setEditingListId,
      openPlannerExercises: spies.openPlannerExercises,
    });
    return {
      flow,
      workoutLists,
      saveTarget,
      setSaveTarget,
      selectedExercise,
      setSelectedExercise,
      view,
      editingListId,
    };
  });
  return { ...hook, spies };
};

const listOf = (lists: unknown[], index = 0) =>
  lists[index] as { id: string; name: string; exercises: Record<string, unknown>[] };

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useListExercises flows", () => {
  it("covers start, edit, cancel and pending id lookup", () => {
    const { result, spies } = setup();
    expect(result.current.flow.pendingAddExerciseIds.size).toBe(0);

    act(() => result.current.flow.handleStartAddExercise({ id: "l1", name: undefined }));
    expect(result.current.flow.pendingAddList).toEqual({ id: "l1", name: "" });
    expect(spies.openPlannerExercises).toHaveBeenCalled();
    expect(result.current.selectedExercise).toBeNull();
    expect([...result.current.flow.pendingAddExerciseIds]).toEqual(["e1", "e2"]);

    act(() => result.current.flow.handleEditWorkout(result.current.workoutLists[1] as never));
    expect(result.current.editingListId).toBe("l2");
    act(() => result.current.flow.handleCloseEditWorkout());
    expect(result.current.editingListId).toBeNull();

    act(() => result.current.flow.handleEditAddExercise({ id: "l2", name: "Pull" }));
    expect(result.current.editingListId).toBe("l2");
    expect(result.current.flow.pendingAddList).toEqual({ id: "l2", name: "Pull" });
    expect(result.current.flow.pendingAddExerciseIds.size).toBe(0);

    act(() => result.current.flow.handleCancelAddExercise());
    expect(result.current.flow.pendingAddList).toBeNull();
    expect(result.current.editingListId).toBeNull();
  });

  it("saves settings with no other pending edit", async () => {
    mockFetch((url, init) => {
      if (init?.method === "PUT" && url.includes("/exercises/e1")) {
        return json({ id: "l1", name: "Push", exercises: [{ id: "e1", restSecs: 90 }] });
      }
      return undefined;
    });
    const { result } = setup();
    let updated: unknown;
    await act(async () => {
      updated = await result.current.flow.handleUpdateWorkoutSettings("l1", "e1", { restSecs: 90 });
    });
    expect(updated).toBeTruthy();
    expect(listOf(result.current.workoutLists).exercises[0].restSecs).toBe(90);
  });

  it("keeps the newest settings when an older save returns first", async () => {
    const resolvers: ((r: Response) => void)[] = [];
    mockFetch((url, init) => {
      if (init?.method !== "PUT" || !url.includes("/exercises/e1")) return undefined;
      return new Promise<Response>((resolve) => resolvers.push(resolve));
    });
    const { result } = setup();
    let first: Promise<unknown> = Promise.resolve();
    let second: Promise<unknown> = Promise.resolve();
    act(() => {
      first = result.current.flow.handleUpdateWorkoutSettings("l1", "e1", { rirEnabled: true });
      second = result.current.flow.handleUpdateWorkoutSettings("l1", "e1", { rirEnabled: false });
    });
    expect(resolvers.length).toBe(2);
    await act(async () => {
      resolvers[0](json({ id: "l1", name: "Push", exercises: [{ id: "e1", rirEnabled: true }] }));
      await first;
    });
    await act(async () => {
      resolvers[1](json({ id: "l1", name: "Push", exercises: [{ id: "e1", rirEnabled: false }] }));
      await second;
    });
    expect(listOf(result.current.workoutLists).exercises[0].rirEnabled).toBe(false);
  });

  it("handles a null settings reply and a reply without the exercise", async () => {
    mockFetch((url, init) => {
      if (init?.method !== "PUT") return undefined;
      if (url.includes("/exercises/e1")) return json({ id: "l1", name: "Push", exercises: [] });
      return json({ id: "l1", name: "Push", exercises: [ex("e1")] });
    });
    const { result } = setup();
    await act(async () => {
      expect(await result.current.flow.handleUpdateWorkoutSettings("l1", "e1", { rirEnabled: true }))
        .toEqual({ id: "l1", name: "Push", exercises: [] });
    });
    await act(async () => {
      await result.current.flow.handleUpdateWorkoutSettings("l1", "e2", { restEnabled: true });
    });
    const e2 = listOf(result.current.workoutLists).exercises.find((e) => e.id === "e2");
    expect(e2?.restEnabled).toBe(true);
  });

  it("rolls back settings on failure and ignores a stale failure", async () => {
    const resolvers: ((r: Response) => void)[] = [];
    mockFetch((url, init) => {
      if (init?.method !== "PUT" || !url.includes("/exercises/e1")) return undefined;
      return new Promise<Response>((resolve) => resolvers.push(resolve));
    });
    const first = setup();
    let pending: Promise<unknown> = Promise.resolve();
    await act(async () => {
      pending = first.result.current.flow.handleUpdateWorkoutSettings("l1", "e1", { restSecs: 120 });
    });
    await act(async () => {
      resolvers[0](json({ error: "bad" }, 500));
      expect(await pending).toBeNull();
    });
    expect(first.spies.showError).toHaveBeenCalledWith("errors.updateRest");
    expect(listOf(first.result.current.workoutLists).exercises[0].restSecs).toBeUndefined();

    // Two in flight; the first fails after the second started, so the newer edit stays.
    const second = setup();
    const failing: ((r: Response) => void)[] = [];
    mockFetch((url, init) => {
      if (init?.method !== "PUT" || !url.includes("/exercises/e1")) return undefined;
      return new Promise<Response>((resolve) => failing.push(resolve));
    });
    let a: Promise<unknown> = Promise.resolve();
    let b: Promise<unknown> = Promise.resolve();
    act(() => {
      a = second.result.current.flow.handleUpdateWorkoutSettings("l1", "e1", { restSecs: 60 });
      b = second.result.current.flow.handleUpdateWorkoutSettings("l1", "e1", { restSecs: 30 });
    });
    await act(async () => {
      failing[0](json({ error: "x" }, 500));
      await a;
    });
    expect(listOf(second.result.current.workoutLists).exercises[0].restSecs).toBe(30);
    await act(async () => {
      failing[1](json({ error: "x" }, 500));
      await b;
    });
    expect(listOf(second.result.current.workoutLists).exercises[0].restSecs).toBeUndefined();
  });

  it("adds an exercise to a list and surfaces a failure", async () => {
    mockFetch((url, init) => {
      if (init?.method === "POST" && url.includes("/workoutlists/l1/exercises")) {
        return json({ id: "l1", name: "Push", exercises: [ex("e1"), ex("e2"), ex("e9")] });
      }
      if (init?.method === "POST" && url.includes("/workoutlists/l2/exercises")) {
        return json({ error: "nope" }, 500);
      }
      return undefined;
    });
    const { result, spies } = setup();
    await act(async () => {
      const updated = await result.current.flow.handleAddExerciseToList("l1", "e9");
      expect(updated).toBeTruthy();
    });
    expect(spies.replaceList).toHaveBeenCalled();
    await act(async () => {
      expect(await result.current.flow.handleAddExerciseToList("l2", "e9")).toBeNull();
    });
    expect(spies.showError).toHaveBeenCalledWith("errors.addExercise");
  });

  it("reorders optimistically and rolls back on failure", async () => {
    mockFetch((url, init) => {
      if (init?.method === "PUT" && url.includes("/reorder")) {
        if (url.includes("/l2/")) return json({ error: "reorder failed" }, 500);
        return json({ id: "l1", name: "Push", exercises: [ex("e2"), ex("e1")] });
      }
      return undefined;
    });
    const { result, spies } = setup();
    await act(async () => {
      await result.current.flow.handleReorderExercises("l1", ["e2", "e1", "missing"]);
    });
    const ids = () => listOf(result.current.workoutLists).exercises.map((e) => e.id);
    expect(ids()).toEqual(["e2", "e1"]);

    await act(async () => {
      await result.current.flow.handleReorderExercises("l1", ["e2", "e1"]);
    });
    expect(ids()).toEqual(["e2", "e1"]);

    await act(async () => {
      await result.current.flow.handleReorderExercises("l2", ["x"]);
    });
    expect(spies.showError).toHaveBeenCalledWith("reorder failed");

    // Failure without a message uses the translated fallback.
    mockFetch((url, init) => {
      if (init?.method === "PUT" && url.includes("/reorder")) return json({}, 500);
      return undefined;
    });
    await act(async () => {
      await result.current.flow.handleReorderExercises("l1", ["e1"]);
    });
  });

  it("direct save guards auth, pending list and selection", async () => {
    const anon = setup({ authenticated: false });
    await act(async () => {
      await anon.result.current.flow.handleSaveDirect();
    });
    expect(anon.spies.goLogin).toHaveBeenCalled();

    mockFetch((url, init) => {
      if (init?.method === "POST" && url.includes("/workoutlists/l1/exercises")) {
        return json({ id: "l1", name: "Push", exercises: [ex("e1"), ex("e2"), ex("e5")] });
      }
      return undefined;
    });
    const { result, spies } = setup();
    await act(async () => {
      await result.current.flow.handleSaveDirect();
    });
    act(() => result.current.flow.handleStartAddExercise({ id: "l1", name: "Push" }));
    await act(async () => {
      await result.current.flow.handleSaveDirect();
    });
    act(() => result.current.setSelectedExercise({ id: "e5", name: "Ex e5" }));
    await act(async () => {
      await result.current.flow.handleSaveDirect();
    });
    expect(result.current.flow.pendingAddList).toEqual({ id: "l1", name: "Push" });
    expect(spies.replaceList).toHaveBeenCalled();
  });

  it("card save opens the target panel and removes an existing exercise", async () => {
    const anon = setup({ authenticated: false });
    await act(async () => {
      await anon.result.current.flow.handleCardSave(ex("e1") as never);
    });
    expect(anon.spies.goLogin).toHaveBeenCalled();

    mockFetch((url, init) => {
      if (init?.method === "DELETE" && url.includes("/exercises/e1")) {
        return json({ id: "l1", name: "Push", exercises: [ex("e2")] });
      }
      return undefined;
    });
    const { result, spies } = setup();
    // No pending list: opens the save panel.
    await act(async () => {
      await result.current.flow.handleCardSave(ex("e1") as never);
    });
    expect(result.current.saveTarget).toEqual(ex("e1"));

    // Pending list that is no longer in state: also opens the save panel.
    act(() => result.current.flow.setPendingAddList({ id: "gone", name: "Gone" }));
    await act(async () => {
      await result.current.flow.handleCardSave(ex("e1") as never);
    });
    expect(result.current.saveTarget).toEqual(ex("e1"));

    // Existing exercise is removed.
    act(() => result.current.flow.setPendingAddList({ id: "l1", name: "Push" }));
    await act(async () => {
      await result.current.flow.handleCardSave(ex("e1") as never);
    });
    expect(listOf(result.current.workoutLists).exercises.map((e) => e.id)).toEqual(["e2"]);

    // Remove failure shows the error.
    mockFetch((url, init) => {
      if (init?.method === "DELETE" && url.includes("/exercises/e2")) return json({ error: "x" }, 500);
      return undefined;
    });
    await act(async () => {
      await result.current.flow.handleCardSave(ex("e2") as never);
    });
    expect(spies.showError).toHaveBeenCalledWith("errors.removeExercise");
  });

  it("card save adds a new exercise, uses the server name and blocks a double tap", async () => {
    let resolveAdd: ((r: Response) => void) | null = null;
    const addCalls = vi.fn();
    mockFetch((url, init) => {
      if (init?.method === "POST" && url.includes("/workoutlists/l1/exercises")) {
        addCalls();
        return new Promise<Response>((resolve) => { resolveAdd = resolve; });
      }
      return undefined;
    });
    const { result } = setup({ lists: [{ id: "l1", name: "", exercises: [] as never[] }] as never });
    act(() => result.current.flow.setPendingAddList({ id: "l1", name: "Fallback" }));
    let first: Promise<void> = Promise.resolve();
    let second: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.flow.handleCardSave(ex("e7") as never);
      second = result.current.flow.handleCardSave(ex("e7") as never);
    });
    expect(addCalls).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveAdd?.(json({ id: "l1", name: "ServerName", exercises: [ex("e7")] }));
      await first;
      await second;
    });
    expect(result.current.flow.pendingAddList).toEqual({ id: "l1", name: "ServerName" });

    // Add failure shows the error; empty server name keeps the pending name.
    mockFetch((url, init) => {
      if (init?.method === "POST" && url.includes("/exercises/e8")) {
        return json({ id: "l2", name: "", exercises: [ex("e8")] });
      }
      if (init?.method === "POST") return json({ error: "x" }, 500);
      return undefined;
    });
    await act(async () => {
      await result.current.flow.handleCardSave(ex("e7") as never);
    });
    act(() => result.current.flow.setPendingAddList({ id: "l2", name: "Keep" }));
    await act(async () => {
      await result.current.flow.handleCardSave(ex("e8") as never);
    });
    expect(result.current.flow.pendingAddList).toEqual({ id: "l2", name: "Keep" });
  });

  it("card save shows the add error", async () => {
    mockFetch((url, init) => {
      if (init?.method === "POST" && url.includes("/exercises/e9")) return json({ error: "x" }, 500);
      return undefined;
    });
    const { result, spies } = setup();
    act(() => result.current.flow.setPendingAddList({ id: "l1", name: "Push" }));
    await act(async () => {
      await result.current.flow.handleCardSave(ex("e9") as never);
    });
    expect(spies.showError).toHaveBeenCalledWith("errors.addExercise");
  });

  it("adds a save target to a list and handles guards and errors", async () => {
    const anon = setup({ authenticated: false });
    await act(async () => {
      await anon.result.current.flow.handleAddToList("l1");
    });
    expect(anon.spies.goLogin).toHaveBeenCalled();

    mockFetch((url, init) => {
      if (init?.method === "POST" && url.includes("/workoutlists/l1/exercises")) {
        return json({ id: "l1", name: "Push", exercises: [ex("e1"), ex("e2"), ex("e3")] });
      }
      if (init?.method === "POST" && url.includes("/workoutlists/l2/exercises")) {
        return json({ error: "x" }, 500);
      }
      return undefined;
    });
    const { result, spies } = setup();
    await act(async () => {
      await result.current.flow.handleAddToList("l1");
    });
    expect(spies.replaceList).not.toHaveBeenCalled();
    act(() => result.current.setSaveTarget(ex("e3") as never));
    await act(async () => {
      await result.current.flow.handleAddToList("l1");
    });
    expect(spies.replaceList).toHaveBeenCalled();
    await act(async () => {
      await result.current.flow.handleAddToList("l2");
    });
    expect(spies.showError).toHaveBeenCalledWith("errors.addExercise");
  });

  it("removes an exercise and reports failure", async () => {
    mockFetch((url, init) => {
      if (init?.method === "DELETE" && url.includes("/exercises/e1")) {
        return json({ id: "l1", name: "Push", exercises: [ex("e2")] });
      }
      if (init?.method === "DELETE" && url.includes("/exercises/e2")) return json({ error: "x" }, 500);
      return undefined;
    });
    const { result, spies } = setup();
    await act(async () => {
      await result.current.flow.handleRemoveExercise("l1", "e1");
    });
    expect(spies.replaceList).toHaveBeenCalled();
    await waitFor(() => expect(result.current.workoutLists[0].exercises.length).toBe(1));
    await act(async () => {
      await result.current.flow.handleRemoveExercise("l1", "e2");
    });
    expect(spies.showError).toHaveBeenCalledWith("errors.removeExercise");
  });
});
