import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { useExerciseCatalog } from "../useExerciseCatalog";

import { PRESETS } from "../../lib/presets";

import type { Exercise } from "../../types/exercise";

describe("useExerciseCatalog (part 1)", () => {
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const catalogArgs = () => ({
  authenticated: true,
  language: "en",
  showError: vi.fn(),
  translate: vi.fn((key: string) => key),
  openPlannerExercises: vi.fn(),
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useExerciseCatalog edge branches", () => {
it("sorts equipment names alphabetically", async () => {
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("public=1")) {
        return Promise.resolve(json([
          { id: "a", name: "A", category: "chest", target: "chest", equipment: "dumbbell" },
          { id: "b", name: "B", category: "chest", target: "chest", equipment: "barbell" },
        ]));
      }
      return Promise.resolve(json([]));
    }));
    const loaded = renderHook(() => useExerciseCatalog(catalogArgs()));
    await waitFor(() => expect(loaded.result.current.exercises).toHaveLength(2));
    expect(loaded.result.current.equipments).toEqual(["barbell", "dumbbell"]);
  });

it("sorts rows without names and ignores late public rejections and custom successes", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("public=1")) {
        return Promise.resolve(json([{ id: "b", category: "chest", target: "chest" }, { id: "a", category: "chest", target: "chest" }]));
      }
      if (url.includes("custom=1")) return Promise.resolve(json([]));
      return Promise.resolve(json({}, 404));
    }));
    const args = catalogArgs();
    const loaded = renderHook(() => useExerciseCatalog(args));
    await waitFor(() => expect(loaded.result.current.exercises).toHaveLength(2));
    expect(new Set(loaded.result.current.exercises?.map((ex) => ex.id))).toEqual(new Set(["a", "b"]));
    loaded.unmount();

    const pendingRejects: Array<(err: Error) => void> = [];
    vi.stubGlobal("fetch", vi.fn(() =>
      new Promise<Response>((_resolve, reject) => { pendingRejects.push(reject); }),
    ));
    const latePublicArgs = catalogArgs();
    const latePublic = renderHook(() => useExerciseCatalog(latePublicArgs));
    latePublic.unmount();
    pendingRejects.forEach((reject) => reject(new Error("late public fail")));
    await act(async () => { await Promise.resolve(); });
    expect(latePublicArgs.showError).not.toHaveBeenCalled();

    const pendingCustom: { resolve: (res: Response) => void } = { resolve: () => {} };
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      if (String(input).includes("public=1")) return Promise.resolve(json([{ id: "p1", name: "Press", category: "chest", target: "chest" }]));
      return new Promise<Response>((resolve) => { pendingCustom.resolve = resolve; });
    }));
    const lateCustomArgs = catalogArgs();
    const lateCustom = renderHook(() => useExerciseCatalog(lateCustomArgs));
    await waitFor(() => expect(lateCustom.result.current.exercises).toHaveLength(1));
    lateCustom.unmount();
    pendingCustom.resolve(json([{ id: "custom-late", name: "Late", category: "back", target: "back", user_id: "u1" }]));
    await act(async () => { await Promise.resolve(); });
    expect(errorSpy).not.toHaveBeenCalledWith("Failed to load custom exercises", expect.anything());
    errorSpy.mockRestore();
  });

it("ignores detail results for selections and workouts closed before the fetch returns", async () => {
    const detailResolvers: Record<string, (res: Response) => void> = {};
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("public=1")) {
        return Promise.resolve(json([{ id: "1", name: "Bench", category: "chest", target: "chest" }]));
      }
      if (url.includes("custom=1")) return Promise.resolve(json([]));
      if (url.startsWith("/api/exercises/")) {
        const id = url.slice("/api/exercises/".length);
        return new Promise<Response>((resolve) => { detailResolvers[id] = resolve; });
      }
      return Promise.resolve(json({}, 404));
    }));
    const args = catalogArgs();
    const { result } = renderHook(() => useExerciseCatalog(args));
    await waitFor(() => expect(result.current.exercises).toHaveLength(1));

    let selection: Promise<void> = Promise.resolve();
    act(() => {
      selection = result.current.handleSelectExercise({
        id: "1",
        name: "Bench",
        category: "chest",
        target: "chest",
      } as Exercise);
      result.current.handleCloseDetail();
    });
    await act(async () => {
      detailResolvers["1"](json({ id: "1", instructions: "Press", instruction_steps: ["Step"] }));
      await selection;
    });
    expect(result.current.selectedExercise).toBeNull();

    act(() => result.current.setExercises(null));
    let workoutOpen: Promise<void> = Promise.resolve();
    act(() => {
      workoutOpen = result.current.handleOpenFromWorkout({ id: "missing", name: "Ghost" } as Exercise);
      result.current.handleCloseDetail();
    });
    await act(async () => {
      detailResolvers.missing(json({ id: "missing", instructions: "Go", instruction_steps: ["Step"] }));
      await workoutOpen;
    });
    expect(result.current.selectedExercise).toBeNull();
  });
  });
});

describe("useExerciseCatalog (part 2)", () => {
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

describe("useExerciseCatalog", () => {
it("loads the catalog, filters, searches and opens details", async () => {
    let fail = false;
    const customs = [
      { id: "custom-1", name: "My Press", category: "chest", target: "chest", user_id: "u1" },
    ] as Exercise[];
    mockFetch((url) => {
      if (url === "/api/exercises?public=1") return fail ? json({ error: "Down" }, 500) : json(catalog);
      if (url === "/api/exercises?custom=1") return json(customs);
      if (url === "/api/exercises") return fail ? json({ error: "Down" }, 500) : json([...catalog, ...customs]);
      if (url.startsWith("/api/exercises/")) return json({ ...catalog[0], instructions: "Press", instruction_steps: ["Step"] });
      return json({}, 404);
    });
    const args = {
      authenticated: true,
      language: "en",
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
      openPlannerExercises: vi.fn(),
    };
    const { result } = renderHook(() => useExerciseCatalog(args));
    await waitFor(() => expect(result.current.exercises).not.toBeNull());
    await waitFor(() => expect(result.current.exercises).toHaveLength(catalog.length + customs.length));
    expect(result.current.equipments.length).toBeGreaterThan(0);
    expect(result.current.hierarchy.length).toBeGreaterThan(0);
    act(() => result.current.setSearchQuery("chest"));
    expect(result.current.searching).toBe(true);
    expect(result.current.searchResults.length).toBeGreaterThan(0);
    act(() => result.current.handleSelectMuscle("chest", "chest"));
    expect(result.current.selected).toEqual({ category: "chest", target: "chest" });
    expect(args.openPlannerExercises).toHaveBeenCalled();
    expect(result.current.selectedTarget).not.toBeNull();
    expect(result.current.selectedCategory).not.toBeNull();
    act(() => result.current.handleSelectCategory("legs"));
    act(() => result.current.handleSelectCategory(null));
    expect(result.current.selected).toBeNull();
    act(() => result.current.handleSelectEquipment("barbell"));
    expect(result.current.selected).toEqual({ equipment: "barbell" });
    act(() => result.current.handleSelectEquipment(null));
    expect(result.current.selected).toBeNull();
    act(() => result.current.handleSelectTarget("missing", "missing"));
    expect(result.current.selectedTarget).toBeNull();
    act(() => result.current.setSortAlpha(true));
    act(() => result.current.setSortByDifficulty(true));

    await act(async () => {
      const detail = await result.current.withExerciseDetails(catalog[0] as Exercise);
      expect(detail.id).toBe("1");
      const again = await result.current.withExerciseDetails({ id: "full", instructions: "x", instruction_steps: ["y"] } as never);
      expect(again.id).toBe("full");
    });
    const guest = renderHook(() => useExerciseCatalog({ ...args, authenticated: false }));
    await waitFor(() => expect(guest.result.current.exercises).toHaveLength(catalog.length));

    fail = true;
    const failing = renderHook(() => useExerciseCatalog({ ...args, authenticated: false }));
    await waitFor(() => expect(failing.result.current.exercises).toBeNull());
    await waitFor(() => expect(args.showError).toHaveBeenCalledWith("errors.loadExercises"));
    await act(async () => {
      await failing.result.current.withExerciseDetails({ id: "missing" } as never);
    });
    expect(args.showError).toHaveBeenCalledWith("errors.loadExercises");
  });

it("reports custom-load failures and ignores late responses after unmount", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetch((url) => {
      if (url === "/api/exercises?public=1") return json(catalog);
      if (url === "/api/exercises?custom=1") return json({ error: "Down" }, 500);
      return json({}, 404);
    });
    const args = {
      authenticated: true,
      language: "en",
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
      openPlannerExercises: vi.fn(),
    };
    const failedCustom = renderHook(() => useExerciseCatalog(args));
    await waitFor(() => expect(args.showError).toHaveBeenCalledWith("errors.loadExercises"));
    expect(failedCustom.result.current.exercises).toHaveLength(catalog.length);
    failedCustom.unmount();

    // Pending public response resolves after unmount: no state update or error.
    let resolvePublic: (res: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => { resolvePublic = resolve; });
    vi.stubGlobal("fetch", vi.fn(() => pending));
    const lateArgs = { ...args, showError: vi.fn() };
    const late = renderHook(() => useExerciseCatalog(lateArgs));
    late.unmount();
    resolvePublic(json(catalog));
    await act(async () => { await pending; });

    // Pending custom response resolves after unmount: no error is shown.
    let resolveCustom: (res: Response) => void = () => {};
    const customPending = new Promise<Response>((resolve) => { resolveCustom = resolve; });
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) =>
      String(input).includes("public=1") ? Promise.resolve(json(catalog)) : customPending));
    const lateCustom = renderHook(() => useExerciseCatalog(lateArgs));
    await waitFor(() => expect(lateCustom.result.current.exercises).not.toBeNull());
    lateCustom.unmount();
    resolveCustom(json({ error: "Down" }, 500));
    await act(async () => { await customPending; });
    expect(lateArgs.showError).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalled();

    // Pending public rejection after unmount: no error is shown.
    let rejectPublic: (err: unknown) => void = () => {};
    const rejecting = new Promise<Response>((_resolve, reject) => { rejectPublic = reject; });
    vi.stubGlobal("fetch", vi.fn(() => rejecting));
    const rejectArgs = { ...args, showError: vi.fn() };
    const lateReject = renderHook(() => useExerciseCatalog(rejectArgs));
    lateReject.unmount();
    rejectPublic(new Error("late public failure"));
    await act(async () => { await Promise.resolve(); });
    expect(rejectArgs.showError).not.toHaveBeenCalled();
  });

it("handles custom rows arriving before public rows and duplicate merges", async () => {
    const custom = { id: "1", name: "Zeta Custom", category: "back", target: "back", user_id: "u1" } as Exercise;
    let resolvePublic: (res: Response) => void = () => {};
    const publicPending = new Promise<Response>((resolve) => { resolvePublic = resolve; });
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) =>
      String(input).includes("custom=1") ? Promise.resolve(json([custom])) : publicPending));
    const args = {
      authenticated: true,
      language: "en",
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
      openPlannerExercises: vi.fn(),
    };
    const { result } = renderHook(() => useExerciseCatalog(args));
    await waitFor(() => expect(result.current.exercises).toHaveLength(1));
    resolvePublic(json([{ ...catalog[0], id: "1", name: "Zeta Public" } as Exercise, catalog[1]]));
    await waitFor(() => expect(result.current.exercises).toHaveLength(2));
    expect(result.current.exercises?.find((ex) => ex.id === "1")?.name).toBe("Zeta Custom");
  });

it("covers empty filters, selection fallbacks, detail loads and workout opens", async () => {
    const detail = { id: "1", name: "Bench Press", instructions: "Press", instruction_steps: ["Step"] };
    mockFetch((url) => {
      if (url === "/api/exercises?public=1") return json(catalog);
      if (url === "/api/exercises?custom=1") return json([]);
      if (url === "/api/exercises/1") return json(detail);
      if (url === "/api/exercises/missing") return json({ error: "nope" }, 404);
      return json({}, 404);
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const args = {
      authenticated: true,
      language: "en",
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
      openPlannerExercises: vi.fn(),
    };
    const { result } = renderHook(() => useExerciseCatalog(args));

    // Before the catalog arrives there are no search results or selections.
    expect(result.current.searchResults).toEqual([]);
    expect(result.current.selectedTarget).toBeNull();
    expect(result.current.selectedCategory).toBeNull();

    await waitFor(() => expect(result.current.exercises).not.toBeNull());
    expect(result.current.searching).toBe(false);
    act(() => result.current.setSearchQuery("   "));
    expect(result.current.searching).toBe(false);
    expect(result.current.searchResults).toEqual([]);

    // A selection with no category or an unknown category resolves to null.
    act(() => result.current.setSelected({ target: "chest" }));
    expect(result.current.selectedTarget).toBeNull();
    act(() => result.current.setSelected({ category: "missing", target: "chest" }));
    expect(result.current.selectedTarget).toBeNull();
    expect(result.current.selectedCategory).toBeNull();

    // Selecting an exercise with no category skips the viewed-target log.
    await act(async () => { await result.current.handleSelectExercise(null); });
    expect(args.openPlannerExercises).not.toHaveBeenCalled();
    await act(async () => {
      await result.current.handleSelectExercise({ id: "1", name: "Bench Press", target: "chest" } as never);
    });
    expect(args.openPlannerExercises).toHaveBeenCalledTimes(1);
    expect(result.current.selectedExercise?.instructions).toBe("Press");

    // A detail load that fails keeps the original row and shows an error.
    await act(async () => {
      await result.current.handleSelectExercise({ id: "missing", category: "chest", target: "chest" } as never);
    });
    expect(result.current.selectedExercise?.id).toBe("missing");
    expect(args.showError).toHaveBeenCalledWith("errors.loadExercises");

    // Opening from a workout uses the library row, or the snapshot when unknown.
    await act(async () => {
      await result.current.handleOpenFromWorkout({ id: "1", name: "Bench Press" } as Exercise);
    });
    expect(result.current.selectedExercise?.instructions).toBe("Press");
    await act(async () => {
      await result.current.handleOpenFromWorkout({ id: "missing", name: "Ghost" } as Exercise);
    });
    expect(result.current.selectedExercise?.name).toBe("Ghost");

    await act(async () => { await result.current.withExerciseDetails(null as never); });
    act(() => result.current.handleCloseDetail());
    expect(result.current.selectedExercise).toBeNull();

    act(() => result.current.setExercises(null));
    expect(result.current.exercises).toBeNull();
  });
  });
});
