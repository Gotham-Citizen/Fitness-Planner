import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { useExerciseCrud } from "../useExerciseCrud";

import type { Exercise, WorkoutList } from "../../types/index"

const mocks = vi.hoisted(() => ({
  createExercise: vi.fn(),
  updateExercise: vi.fn(),
  deleteExercise: vi.fn(),
  fetchWorkoutLists: vi.fn(),
}));

const list = { id: "l1", name: "Push", exercises: [{ id: "e1" }, { id: "e2" }] } as unknown as WorkoutList;

const makeArgs = () => ({
  authenticated: true,
  setExercises: vi.fn(),
  workoutLists: [list],
  setWorkoutLists: vi.fn(),
  addExerciseToList: vi.fn(async () => list),
  goLogin: vi.fn(),
  openPlannerExercises: vi.fn(),
  setSelected: vi.fn(),
  setSelectedExercise: vi.fn(),
});

type StateUpdater<T> = (prev: T) => T;

const lastUpdater = <T,>(mock: { mock: { calls: unknown[][] } }): StateUpdater<T> =>
  mock.mock.calls.at(-1)?.[0] as StateUpdater<T>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

const mockFetch = (handler: Handler) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

const list_23 = { id: "l1", name: "Push", exercises: [] } as unknown as WorkoutList;

const json_24 = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

const list_25 = { id: "l1", name: "Push", exercises: [{ id: "e1" }, { id: "e2" }] } as unknown as WorkoutList;

vi.mock("../../lib/index", () => ({
  createExercise: (...args: unknown[]) => mocks.createExercise(...args),
  updateExercise: (...args: unknown[]) => mocks.updateExercise(...args),
  deleteExercise: (...args: unknown[]) => mocks.deleteExercise(...args),
  fetchWorkoutLists: (...args: unknown[]) => mocks.fetchWorkoutLists(...args),
}));

describe("useExerciseCrud part 1", () => {
  afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.style.overflow = "";
  document.body.classList.remove("panel-open");
});

  describe("useExerciseCrud state updaters", () => {
it("applies the create, update and delete updaters for missing state", async () => {
    mocks.createExercise.mockResolvedValue({ id: "e7", name: "New" });
    mocks.updateExercise.mockResolvedValue({ id: "e1", name: "Updated" });
    mocks.deleteExercise.mockResolvedValue({ ok: true });
    mocks.fetchWorkoutLists.mockResolvedValue([list]);
    const args = makeArgs();
    const { result } = renderHook(() => useExerciseCrud(args as never));

    // A record without both filters must not drive the catalog selection.
    await act(async () => {
      await result.current.handleCreateExercise({ name: "New" } as never);
    });
    expect(args.setSelected).not.toHaveBeenCalled();
    expect(args.openPlannerExercises).toHaveBeenCalled();
    const addUpdater = lastUpdater<Exercise[] | null>(args.setExercises);
    expect(addUpdater(null)).toEqual([{ id: "e7", name: "New" }]);
    expect(addUpdater([{ id: "e1" } as Exercise])).toHaveLength(2);

    await act(async () => {
      await result.current.handleUpdateExercise("e1", { name: "Updated" });
    });
    const updateExercises = lastUpdater<Exercise[] | null>(args.setExercises);
    expect(updateExercises(null)).toBeNull();
    expect(updateExercises([{ id: "e1", name: "Old" } as Exercise])?.[0]?.name).toBe("Updated");
    expect(updateExercises([{ id: "e2" } as Exercise])?.[0]?.id).toBe("e2");
    const updateSelection = lastUpdater<Exercise | null>(args.setSelectedExercise);
    expect(updateSelection(null)).toBeNull();

    await act(async () => {
      await result.current.handleDeleteExercise("e1");
    });
    const deleteExercises = lastUpdater<Exercise[] | null>(args.setExercises);
    expect(deleteExercises(null)).toBeNull();
    const deleteSelection = lastUpdater<Exercise | null>(args.setSelectedExercise);
    expect(deleteSelection(null)).toBeNull();
    const deleteLists = lastUpdater<WorkoutList[]>(args.setWorkoutLists);
    expect(deleteLists([list])[0]?.exercises.map((ex) => ex.id)).toEqual(["e2"]);

    // A missing list is a no-op, and null never opens the custom form.
    act(() => result.current.handleOpenCustomInEdit(null));
    act(() => result.current.handleOpenCustomInEdit(undefined));
    expect(result.current.showCustomForm).toBe(false);
  });
  });
});

describe("useExerciseCrud part 2", () => {
  beforeEach(() => {
  vi.useRealTimers();
  mocks.createExercise.mockImplementation(async (input: Record<string, unknown>) => ({ id: "e9", ...input }));
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("useExerciseCrud", () => {
it("creates, updates and deletes custom exercises", async () => {
    mockFetch((url, init) => {
      if (url === "/api/exercises" && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        return json({ id: "e9", ...body });
      }
      if (url === "/api/exercises/e1" && init?.method === "PUT") return json({ id: "e1", name: "Updated" });
      if (url === "/api/exercises/e1" && init?.method === "DELETE") return json({ ok: true });
      if (url === "/api/workoutlists" && !init?.method) return json([list_23]);
      return json({}, 404);
    });
    const workoutLists = [{ id: "l1", name: "Push", exercises: [{ id: "e1" }, { id: "e2" }] }] as unknown as WorkoutList[];
    const args = {
      authenticated: true,
      setExercises: vi.fn(),
      workoutLists,
      setWorkoutLists: vi.fn(),
      addExerciseToList: vi.fn(async () => list_23),
      goLogin: vi.fn(),
      openPlannerExercises: vi.fn(),
      setSelected: vi.fn(),
      setSelectedExercise: vi.fn(),
    };
    const { result } = renderHook((props) => useExerciseCrud(props as never), { initialProps: args });
    const input = { name: "Custom", category: "chest", target: "chest", equipment: "bodyweight" };
    await act(async () => {
      const ex = await result.current.handleCreateExercise(input);
      expect(ex?.id).toBe("e9");
    });
    expect(args.setExercises).toHaveBeenCalled();
    expect(args.setSelected).toHaveBeenCalledWith({ category: "chest", target: "chest" });
    expect(args.openPlannerExercises).toHaveBeenCalled();

    act(() => result.current.handleOpenCustomInEdit(list_23));
    expect(result.current.showCustomForm).toBe(true);
    await act(async () => {
      await result.current.handleCreateExercise(input);
    });
    expect(args.addExerciseToList).toHaveBeenCalledWith("l1", "e9");
    act(() => result.current.handleOpenCustomInEdit({ id: "missing" } as WorkoutList));
    act(() => result.current.handleCloseCustomForm());
    expect(result.current.showCustomForm).toBe(false);

    await act(async () => {
      const updated = await result.current.handleUpdateExercise("e1", { name: "Updated" });
      expect(updated.id).toBe("e1");
    });
    const updateExercises = args.setExercises.mock.calls.at(-1)?.[0] as (prev: Exercise[]) => Exercise[];
    expect(updateExercises([{ id: "e1" } as Exercise])[0].name).toBe("Updated");
    const selectedUpdater = args.setSelectedExercise.mock.calls.at(-1)?.[0] as (prev: Exercise | null) => Exercise | null;
    expect(selectedUpdater({ id: "e1" } as Exercise)?.name).toBe("Updated");
    expect(selectedUpdater({ id: "e2" } as Exercise)?.id).toBe("e2");

    await act(async () => {
      await result.current.handleDeleteExercise("e1");
    });
    const deleteUpdater = args.setExercises.mock.calls.at(-1)?.[0] as (prev: Exercise[]) => Exercise[];
    expect(deleteUpdater([{ id: "e1" } as Exercise])).toEqual([]);
    const selectedDelete = args.setSelectedExercise.mock.calls.at(-1)?.[0] as (prev: Exercise | null) => Exercise | null;
    expect(selectedDelete({ id: "e1" } as Exercise)).toBeNull();
    const listsUpdater = args.setWorkoutLists.mock.calls.at(-1)?.[0] as (prev: WorkoutList[]) => WorkoutList[];
    expect(listsUpdater(workoutLists)[0].exercises.map((ex) => ex.id)).toEqual(["e2"]);

    const guest = { ...args, authenticated: false };
    const guestHook = renderHook(() => useExerciseCrud(guest as never));
    await act(async () => {
      await guestHook.result.current.handleCreateExercise(input);
    });
    act(() => guestHook.result.current.handleOpenCustomInEdit(list_23));
    expect(guest.goLogin).toHaveBeenCalled();
  });
  });
});

describe("useExerciseCrud part 3", () => {
  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("useExerciseCrud baseline branches", () => {
  it("covers updater fallbacks and exercises without filters", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "/api/exercises" && init?.method === "POST") {
          const body = JSON.parse(String(init.body)) as { name: string; category?: string; target?: string };
          if (!body.category || !body.target) return json_24({ id: "e9", name: body.name });
          return json_24({ id: "e10", ...body });
        }
        if (url === "/api/exercises/e1" && init?.method === "PUT") return json_24({ id: "e1", name: "Updated" });
        if (url === "/api/exercises/e1" && init?.method === "DELETE") return json_24({ ok: true });
        if (url === "/api/workoutlists") return json_24([list_25]);
        return json_24({}, );
      }),
    );

    const args = {
      authenticated: true,
      setExercises: vi.fn(),
      workoutLists: [list_25],
      setWorkoutLists: vi.fn(),
      addExerciseToList: vi.fn(async () => list_25),
      goLogin: vi.fn(),
      openPlannerExercises: vi.fn(),
      setSelected: vi.fn(),
      setSelectedExercise: vi.fn(),
    };
    const { result } = renderHook(() => useExerciseCrud(args as never));

    await act(async () => {
      await result.current.handleCreateExercise({ name: "Custom", category: "chest", target: "chest", equipment: "bodyweight" });
    });
    const createUpdater = args.setExercises.mock.calls.at(-1)?.[0] as (prev: Exercise[] | null) => Exercise[] | null;
    expect(createUpdater(null)).toHaveLength(1);
    expect(createUpdater([])).toHaveLength(1);

    args.setSelected.mockClear();
    await act(async () => {
      await result.current.handleCreateExercise({ name: "NoFilters", equipment: "bodyweight" } as never);
    });
    expect(args.setSelected).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.handleUpdateExercise("e1", { name: "Updated" });
    });
    const updateUpdater = args.setExercises.mock.calls.at(-1)?.[0] as (prev: Exercise[] | null) => Exercise[] | null;
    expect(updateUpdater(null)).toBeNull();
    const previous = [{ id: "e1", name: "Old" }, { id: "e2", name: "Other" }] as Exercise[];
    const updated = updateUpdater(previous);
    expect(updated?.[0].name).toBe("Updated");
    expect(updated?.[1]).toBe(previous[1]);
    const selectedUpdate = args.setSelectedExercise.mock.calls.at(-1)?.[0] as (prev: Exercise | null) => Exercise | null;
    expect(selectedUpdate(null)).toBeNull();
    expect(selectedUpdate({ id: "e2" } as Exercise)?.id).toBe("e2");

    await act(async () => {
      await result.current.handleDeleteExercise("e1");
    });
    const deleteUpdater = args.setExercises.mock.calls.at(-1)?.[0] as (prev: Exercise[] | null) => Exercise[] | null;
    expect(deleteUpdater(null)).toBeNull();
    const selectedDelete = args.setSelectedExercise.mock.calls.at(-1)?.[0] as (prev: Exercise | null) => Exercise | null;
    expect(selectedDelete(null)).toBeNull();
    expect(selectedDelete({ id: "e2" } as Exercise)?.id).toBe("e2");

    act(() => { result.current.handleOpenCustomInEdit(list_25); });
    expect(result.current.showCustomForm).toBe(true);
    act(() => { result.current.handleCloseCustomForm(); });
    expect(result.current.showCustomForm).toBe(false);
  });

  it("covers auth guard, missing list guard, and refresh failure", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.fetchWorkoutLists.mockRejectedValueOnce(new Error("refresh down"));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "/api/exercises" && init?.method === "POST") return json_24({ id: "e10", name: "X", category: "chest", target: "chest" });
        if (url === "/api/exercises/e1" && init?.method === "PUT") return json_24({ id: "e1", name: "Updated" });
        if (url === "/api/workoutlists") return new Response("boom", { status: 500 });
        return json_24({});
      }),
    );

    const args = {
      authenticated: false,
      setExercises: vi.fn(),
      workoutLists: [list_25],
      setWorkoutLists: vi.fn(),
      addExerciseToList: vi.fn(async () => list_25),
      goLogin: vi.fn(),
      openPlannerExercises: vi.fn(),
      setSelected: vi.fn(),
      setSelectedExercise: vi.fn(),
    };
    const { result, rerender } = renderHook((props: typeof args) => useExerciseCrud(props as never), { initialProps: args });

    await act(async () => {
      expect(await result.current.handleCreateExercise({ name: "X" } as never)).toBeNull();
    });
    expect(args.goLogin).toHaveBeenCalled();

    act(() => { result.current.handleOpenCustomInEdit(list_25); });
    expect(args.goLogin).toHaveBeenCalledTimes(2);
    act(() => { result.current.handleOpenCustomInEdit(null); });

    const authed = { ...args, authenticated: true, goLogin: vi.fn() };
    rerender(authed);
    act(() => { result.current.handleOpenCustomInEdit({ ...list_25, id: "missing" } as WorkoutList); });
    expect(result.current.showCustomForm).toBe(false);

    await act(async () => {
      await result.current.handleUpdateExercise("e1", { name: "Updated" });
    });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
});
