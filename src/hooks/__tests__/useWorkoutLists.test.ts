import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useWorkoutLists } from "../useWorkoutLists";

import type { Exercise } from "../../types/exercise";
import type { WorkoutList } from "../../types/workout";

describe("useWorkoutLists (part 1)", () => {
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

describe("useWorkoutLists fallbacks", () => {
const exercise = { id: "1", name: "Squat" } as Exercise;

const preset = {
    id: "day",
    goal: "build",
    equipment: "gym",
    name: { en: "Day", zh: "日", es: "Día" },
    slots: [{ exercise: "Squat", sets: 3, reps: "8" }],
  };

const listArgs = (overrides: Record<string, unknown> = {}) => ({
    authenticated: true,
    exercises: [exercise],
    goLogin: vi.fn(),
    saveTarget: exercise,
    showError: vi.fn(),
    translate: vi.fn((key: string, opts?: Record<string, unknown>) => `${key}:${opts?.name ?? ""}`),
    language: "en",
    setJournalFilterListId: vi.fn(),
    ...overrides,
  });

const createHandler = (state: { lists: WorkoutList[]; created: number }): Handler => (url, init) => {
    const method = init?.method;
    if (url === "/api/workoutlists" && !method) return json(state.lists);
    if (url === "/api/workoutlists" && method === "POST") {
      const body = JSON.parse(String(init?.body));
      if (body.name === "Race") return json({ error: "Name exists" }, 409);
      if (body.name === "Ghost") return json({ error: "Name exists", existing: { id: "remote", name: "Ghost" } }, 409);
      if (body.name === "Fail") return json({ error: "Boom" }, 500);
      state.created += 1;
      return json({ id: `new-${state.created}`, name: body.name, exercises: body.exercises || [] });
    }
    if (url.startsWith("/api/workoutlists/") && method === "PUT") {
      const id = url.split("/").pop();
      const body = JSON.parse(String(init?.body));
      if (body.name === "RenameFail") return json({ error: "Rename failed" }, 500);
      if (body.name === "RenameEmpty") return Promise.reject(new Error(""));
      return json({ id, name: body.name, exercises: [] });
    }
    if (url.startsWith("/api/workoutlists/") && method === "DELETE") {
      const id = url.split("/").pop();
      if (id === "pfail") return json({ error: "Nope" }, 500);
      if (id === "pempty") return Promise.reject(new Error(""));
      return json({ ok: true });
    }
    return json({}, 404);
  };

it("ignores a stale list load and reports load failures", async () => {
    let resolveFirst: (r: Response) => void = () => {};
    let resolveSecond: (r: Response) => void = () => {};
    const calls: Array<Promise<Response>> = [
      new Promise<Response>((res) => { resolveFirst = res; }),
      new Promise<Response>((res) => { resolveSecond = res; }),
    ];
    let call = 0;
    vi.stubGlobal("fetch", vi.fn(() => calls[call++]));
    const args = listArgs();
    const { result, rerender } = renderHook(
      ({ authenticated }) => useWorkoutLists({ ...args, authenticated }),
      { initialProps: { authenticated: true } },
    );
    await waitFor(() => expect(call).toBe(1));
    rerender({ authenticated: false });
    rerender({ authenticated: true });
    await waitFor(() => expect(call).toBe(2));

    resolveSecond(json([{ id: "l2", name: "Second", exercises: [] }]));
    await waitFor(() => expect(result.current.workoutLists.map((l) => l.id)).toEqual(["l2"]));
    await act(async () => {
      resolveFirst(json([{ id: "l1", name: "First", exercises: [] }]));
    });
    expect(result.current.workoutLists.map((l) => l.id)).toEqual(["l2"]);

    const failingArgs = listArgs();
    mockFetch(() => json({ error: "Down" }, 500));
    renderHook(() => useWorkoutLists(failingArgs));
    await waitFor(() => expect(failingArgs.showError).toHaveBeenCalledWith("errors.loadLists:"));
  });

it("handles non-string names, unauth guards, empty presets and 409 fallbacks", async () => {
    const state = { lists: [] as WorkoutList[], created: 0 };
    mockFetch(createHandler(state));
    const args = listArgs();
    const { result } = renderHook(() => useWorkoutLists(args));
    await waitFor(() => expect(result.current.listsGenerationRef.current).toBe(1));

    expect(await result.current.handleCreateList(undefined as never)).toEqual({ status: "empty" });
    expect(await result.current.handleCreateListFromSave(undefined as never)).toEqual({ status: "empty" });
    expect(await result.current.handleRenameList("l1", undefined as never)).toBeNull();

    // 409 without an existing list falls through to the server message.
    expect(await result.current.handleCreateList("Race")).toEqual({ status: "error" });
    expect(args.showError).toHaveBeenLastCalledWith("Name exists");
    // Non-409 failures use the translated fallback.
    expect(await result.current.handleCreateList("Fail")).toEqual({ status: "error" });
    expect(args.showError).toHaveBeenLastCalledWith(expect.stringContaining("errors.createList"));
    // 409 with an existing list returns a duplicate conflict.
    expect(await result.current.handleCreateList("Ghost")).toMatchObject({ status: "duplicate" });

    expect(await result.current.handleCreateListFromSave("Race")).toEqual({ status: "error" });
    expect(await result.current.handleCreateListFromSave("Fail")).toEqual({ status: "error" });
    expect(await result.current.handleCreateListFromSave("Ghost")).toMatchObject({ status: "duplicate" });

    // Empty slots resolve to no list.
    expect(await result.current.handleAddPreset({ ...preset, slots: [] } as never)).toBeNull();

    const unauth = listArgs({ authenticated: false });
    const guest = renderHook(() => useWorkoutLists(unauth));
    expect(await guest.result.current.handleCreateListFromSave("Push")).toEqual({ status: "auth" });
    expect(await guest.result.current.handleAddPreset(preset as never)).toBeNull();
    expect(unauth.goLogin).toHaveBeenCalledTimes(2);
  });

it("creates conflicts for client lists and server duplicates, and covers rename flows", async () => {
    const state = {
      lists: [{ id: "l1", name: "Push", exercises: [] }] as WorkoutList[],
      created: 0,
    };
    mockFetch(createHandler(state));
    const args = listArgs();
    const { result } = renderHook(() => useWorkoutLists(args));
    await waitFor(() => expect(result.current.workoutLists).toHaveLength(1));

    expect(await result.current.handleCreateListFromSave("Push")).toMatchObject({ status: "duplicate" });
    expect(await result.current.handleCreateListFromSave("push")).toMatchObject({ status: "conflict" });
    expect(await result.current.handleCreateList("Ghost")).toMatchObject({ status: "duplicate" });

    expect(await result.current.handleRenameList("l1", "Push", { checkConflict: true })).toMatchObject({
      status: "duplicate",
    });
    expect(await result.current.handleRenameList("l1", "push", { checkConflict: true })).toMatchObject({
      status: "conflict",
    });
    expect(await result.current.handleRenameList("l1", "Push", { checkConflict: true, ignoreId: "l1" })).toMatchObject({
      name: "Push",
    });
    expect(await result.current.handleRenameList("l1", "Fresh", { checkConflict: true })).toMatchObject({
      name: "Fresh",
    });

    expect(await result.current.handleRenameList("l1", "RenameFail")).toBeNull();
    expect(args.showError).toHaveBeenLastCalledWith("Rename failed");
    expect(await result.current.handleRenameList("l1", "RenameEmpty")).toBeNull();
    expect(args.showError).toHaveBeenLastCalledWith(expect.stringContaining("errors.renameList"));
  });

it("removes an existing preset and drops it from editing and journal filters", async () => {
    const state = {
      lists: [
        { id: "p1", name: "Day", exercises: [] },
        { id: "p2", name: "Day", exercises: [] },
      ] as unknown as WorkoutList[],
      created: 0,
    };
    mockFetch(createHandler(state));
    const args = listArgs({
      setJournalFilterListId: vi.fn((updater: unknown) => {
        if (typeof updater === "function") updater("p1");
      }),
    });
    const { result } = renderHook(() => useWorkoutLists(args));
    await waitFor(() => expect(result.current.workoutLists).toHaveLength(2));
    act(() => result.current.setEditingListId("p1"));
    await act(async () => {
      expect(await result.current.handleAddPreset(preset as never)).toMatchObject({ id: "p1" });
    });
    expect(result.current.workoutLists.map((l) => l.id)).toEqual(["p2"]);
    expect(result.current.editingListId).toBeNull();
    expect(args.setJournalFilterListId).toHaveBeenCalledWith(expect.any(Function));

    // A second toggle with different active filters keeps them.
    const keepArgs = listArgs({
      setJournalFilterListId: vi.fn((updater: unknown) => {
        if (typeof updater === "function") updater("other");
      }),
    });
    const second = renderHook(() => useWorkoutLists(keepArgs));
    await waitFor(() => expect(second.result.current.workoutLists).toHaveLength(2));
    act(() => second.result.current.setEditingListId("other"));
    await act(async () => {
      expect(await second.result.current.handleAddPreset(preset as never)).toMatchObject({ id: "p1" });
    });
    expect(second.result.current.editingListId).toBe("other");

    // Failed preset toggles report the error message or the translated fallback.
    mockFetch(createHandler({ lists: [{ id: "pfail", name: "Day", exercises: [] } as WorkoutList], created: 0 }));
    const third = renderHook(() => useWorkoutLists(listArgs()));
    await waitFor(() => expect(third.result.current.workoutLists).toHaveLength(1));
    await act(async () => {
      expect(await third.result.current.handleAddPreset(preset as never)).toBeNull();
    });
    expect(third.result.current.workoutLists).toHaveLength(1);

    const fallbackArgs = listArgs();
    mockFetch(createHandler({ lists: [{ id: "pempty", name: "Day", exercises: [] } as WorkoutList], created: 0 }));
    const fourth = renderHook(() => useWorkoutLists(fallbackArgs));
    await waitFor(() => expect(fourth.result.current.workoutLists).toHaveLength(1));
    await act(async () => {
      expect(await fourth.result.current.handleAddPreset(preset as never)).toBeNull();
    });
    expect(fallbackArgs.showError).toHaveBeenCalledWith(expect.stringContaining("errors.createList"));
  });

it("removes lists with matching and non-matching active filters, and reports failures", async () => {
    const state = {
      lists: [
        { id: "l1", name: "Push", exercises: [] },
        { id: "l2", name: "Legs", exercises: [] },
      ] as unknown as WorkoutList[],
      created: 0,
    };
    mockFetch(createHandler(state));
    const args = listArgs({
      setJournalFilterListId: vi.fn((updater: unknown) => {
        if (typeof updater === "function") updater("l1");
      }),
    });
    const { result } = renderHook(() => useWorkoutLists(args));
    await waitFor(() => expect(result.current.workoutLists).toHaveLength(2));
    act(() => result.current.setEditingListId("l1"));
    await act(async () => {
      await result.current.handleRemoveList("l1");
    });
    expect(result.current.editingListId).toBeNull();

    act(() => result.current.setEditingListId("other"));
    await act(async () => {
      await result.current.handleRemoveList("l2");
    });
    expect(result.current.editingListId).toBe("other");

    const failArgs = listArgs();
    mockFetch((url, init) => {
      if (init?.method === "DELETE") return json({ error: "Nope" }, 500);
      return json([]);
    });
    const failing = renderHook(() => useWorkoutLists(failArgs));
    await waitFor(() => expect(failing.result.current.listsGenerationRef.current).toBe(1));
    await act(async () => {
      await failing.result.current.handleRemoveList("l1");
    });
    expect(failArgs.showError).toHaveBeenCalledWith("errors.deleteList:");
  });
  });
});

describe("useWorkoutLists (part 2)", () => {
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

describe("useWorkoutLists", () => {
const baseArgs = () => ({
    authenticated: true,
    exercises: [{ id: "1", name: "Squat" }] as never,
    goLogin: vi.fn(),
    saveTarget: { id: "1", name: "Squat" } as never,
    showError: vi.fn(),
    translate: vi.fn((key: string, opts?: Record<string, unknown>) => `${key}:${opts?.name ?? ""}`),
    language: "en",
    setJournalFilterListId: vi.fn(),
  });

it("loads lists and runs create, conflict, rename and remove flows", async () => {
    let created = 0;
    mockFetch((url, init) => {
      if (url === "/api/workoutlists" && !init?.method) return json([{ id: "l1", name: "Push", exercises: [] }]);
      if (url === "/api/workoutlists" && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        if (body.name.toLowerCase() === "hidden") return json({ error: "Name exists", existing: { id: "l9", name: "Hidden" } }, 409);
        created += 1;
        return json({ id: `new${created}`, name: body.name, exercises: body.exercises || [] });
      }
      if (url === "/api/workoutlists/l1" && init?.method === "PUT") {
        const body = JSON.parse(String(init.body));
        return json({ id: "l1", name: body.name, exercises: [] });
      }
      if (url === "/api/workoutlists/l1" && init?.method === "DELETE") return json({ ok: true });
      return json({}, 404);
    });
    const args = baseArgs();
    const { result } = renderHook(() => useWorkoutLists(args));
    await waitFor(() => expect(result.current.workoutLists).toHaveLength(1));

    expect(await result.current.handleCreateList("")).toEqual({ status: "empty" });
    expect(await result.current.handleCreateList("Push")).toMatchObject({ status: "duplicate" });
    expect(await result.current.handleCreateList("push")).toMatchObject({ status: "conflict", proposed: "push" });
    expect(await result.current.handleCreateList("Push Two")).toMatchObject({ status: "created" });
    await act(async () => {
      expect(await result.current.handleCreateList("hidden")).toMatchObject({ status: "conflict" });
    });
    expect(args.showError).toHaveBeenCalled();

    expect(await result.current.handleCreateListFromSave("Push")).toMatchObject({ status: "duplicate" });
    expect(await result.current.handleCreateListFromSave("Arms")).toMatchObject({ status: "created" });

    await act(async () => {
      const renamed = await result.current.handleRenameList("l1", "Push A");
      expect(renamed).toMatchObject({ name: "Push A" });
    });
    expect(await result.current.handleRenameList("l1", "  ")).toBeNull();

    await act(async () => {
      await result.current.handleRemoveList("l1");
    });
    expect(result.current.workoutLists.find((l) => l.id === "l1")).toBeUndefined();
    expect(args.setJournalFilterListId).toHaveBeenCalled();
  });

it("sends unauthenticated users to login and adds presets", async () => {
    const unauth = baseArgs();
    unauth.authenticated = false;
    const guest = renderHook(() => useWorkoutLists(unauth));
    expect(await guest.result.current.handleCreateList("Push")).toEqual({ status: "auth" });
    expect(unauth.goLogin).toHaveBeenCalled();

    mockFetch((url, init) => {
      if (url === "/api/workoutlists" && init?.method === "POST") return json({ id: "p1", name: "Day", exercises: [] });
      return json({}, 404);
    });
    const args = baseArgs();
    const { result } = renderHook(() => useWorkoutLists(args));
    const preset = {
      id: "x",
      goal: "build",
      equipment: "gym",
      name: { en: "Day" },
      slots: [{ exercise: "Squat", sets: 3, reps: "8" }],
    };
    await act(async () => {
      const list = await result.current.handleAddPreset(preset as never);
      expect(list).toMatchObject({ id: "p1" });
    });
  });
  });
});
