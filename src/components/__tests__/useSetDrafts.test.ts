import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { useSetDrafts } from "../organisms/WorkoutSessionView/useSetDrafts";

import "../../utils/i18n";

describe("useSetDrafts (part 1)", () => {
describe("useSetDrafts branch gaps", () => {
  it("handles missing reps, null commits and weight draft deletion paths", () => {
    const onUpdateSet = vi.fn().mockResolvedValue(undefined);
    const session = {
      id: "s1",
      sets: [{ id: "set1", exercise_id: "ex1", weight: 80, weight_unit: "kg" }],
    };
    const { result } = renderHook(() =>
      useSetDrafts({ session: session as never, onUpdateSet, userScale: "rir" }),
    );

    const set = session.sets[0] as never;
    expect(result.current.repsFor(set)).toBeNull();

    act(() => result.current.handleSetChange("set1", "reps", null));
    expect(result.current.repDrafts.set1).toBe("");

    act(() => result.current.handleSetChange("set1", "reps", "abc"));
    let parsed: number | null = null;
    act(() => {
      parsed = result.current.commitReps("set1");
    });
    expect(parsed).toBeNull();
    expect(result.current.repDrafts.set1).toBe("");
    expect(onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ reps: null, rir: null }));

    act(() => result.current.commitWeight("missing"));

    onUpdateSet.mockClear();
    act(() => result.current.handleSetChange("set1", "weight", "bad"));
    expect(result.current.weightDrafts.set1).toBeUndefined();
    act(() => result.current.handleSetChange("set1", "weight", "80"));
    expect(onUpdateSet).not.toHaveBeenCalled();
    act(() => result.current.handleSetChange("set1", "weight", "90"));
    expect(onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ weight: 90, rir: null }));
  });

  it("handles a session without sets, missing set ids and unprescribed reps", () => {
    const onUpdateSet = vi.fn().mockResolvedValue(undefined);
    const initial = {
      id: "s1",
      sets: [{ id: "set1", exercise_id: "ex1", reps: 5, weight: 80, weight_unit: "kg", rir: 1 }],
    };
    const { result, rerender } = renderHook(
      ({ session }) => useSetDrafts({ session: session as never, onUpdateSet, userScale: "rir" }),
      { initialProps: { session: initial } },
    );
    act(() => result.current.handleSetChange("set1", "reps", "7"));

    rerender({ session: { id: "s1" } as never });
    let committed: number | null = null;
    act(() => {
      committed = result.current.commitReps("set1");
    });
    expect(committed).toBe(7);
    expect(onUpdateSet).not.toHaveBeenCalled();
    act(() => expect(result.current.flushRepDrafts()).toEqual([]));

    const emptyReps = { id: "s2", sets: [{ id: "set2", weight: 50, weight_unit: "kg" }] };
    const second = renderHook(() =>
      useSetDrafts({ session: emptyReps as never, onUpdateSet, userScale: "rir" }),
    );
    let flushed: { reps?: number | null }[] = [];
    act(() => {
      flushed = second.result.current.flushRepDrafts();
    });
    expect(flushed[0].reps).toBeNull();
  });

  it("toggles the unit from lbs without a reps draft and keeps missing RIR null", () => {
    const onUpdateSet = vi.fn().mockResolvedValue(undefined);
    const session = {
      id: "s1",
      sets: [{ id: "set1", exercise_id: "ex1", reps: 8, weight: 80, weight_unit: "lbs" }],
    };
    const { result } = renderHook(() =>
      useSetDrafts({ session: session as never, onUpdateSet, userScale: "rir" }),
    );
    act(() => result.current.handleToggleUnit(session.sets[0] as never));
    expect(onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ weightUnit: "kg", rir: null }));
  });

  it("covers RIR edits, weight draft deletion, kg toggle, flush and missing sets", () => {
    const onUpdateSet = vi.fn().mockResolvedValue(undefined);
    const session = {
      id: "s1",
      sets: [{ id: "set1", exercise_id: "ex1", reps: 8, weight: 80, weight_unit: "kg", rir: 2 }],
    };
    const set = session.sets[0] as never;
    const { result } = renderHook(() =>
      useSetDrafts({ session: session as never, onUpdateSet, userScale: "rir" }),
    );

    // Missing draft and unknown set ids are tolerated.
    expect(result.current.commitReps("unknown")).toBeNull();
    act(() => result.current.handleSetChange("unknown", "reps", "5"));

    // Invalid weight drops an existing draft, then tolerates a missing draft.
    act(() => result.current.draftWeight("set1", "90"));
    expect(result.current.weightDrafts.set1).toBe("90");
    act(() => result.current.handleSetChange("set1", "weight", "bad"));
    expect(result.current.weightDrafts.set1).toBeUndefined();
    act(() => result.current.handleSetChange("set1", "weight", "bad"));

    // Unchanged weight clears the draft, with and without a stored draft.
    act(() => result.current.draftWeight("set1", "80"));
    act(() => result.current.handleSetChange("set1", "weight", "80"));
    expect(result.current.weightDrafts.set1).toBeUndefined();
    onUpdateSet.mockClear();
    act(() => result.current.handleSetChange("set1", "weight", "80"));
    expect(onUpdateSet).not.toHaveBeenCalled();

    // Committing a weight draft saves it and clears the draft.
    act(() => result.current.draftWeight("set1", "95"));
    act(() => result.current.commitWeight("set1"));
    expect(onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ weight: 95 }));
    expect(result.current.weightDrafts.set1).toBeUndefined();
    onUpdateSet.mockClear();
    act(() => result.current.handleSetChange("set1", "weight", "100"));
    expect(onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ weight: 100 }));

    // RIR handles numbers, null, empty text and an explicit scale.
    onUpdateSet.mockClear();
    act(() => result.current.handleSetChange("set1", "rir", "3"));
    expect(onUpdateSet).toHaveBeenLastCalledWith("s1", "set1", expect.objectContaining({ rir: 3, effortScale: "rir" }));
    act(() => result.current.handleSetChange("set1", "rir", null));
    expect(onUpdateSet).toHaveBeenLastCalledWith("s1", "set1", expect.objectContaining({ rir: null }));
    act(() => result.current.handleSetChange("set1", "rir", "", "rpe"));
    expect(onUpdateSet).toHaveBeenLastCalledWith("s1", "set1", expect.objectContaining({ rir: null, effortScale: "rpe" }));

    // Flushing uses the committed reps draft, and a kg toggle flips to lbs.
    act(() => result.current.handleSetChange("set1", "reps", "6"));
    expect(result.current.flushRepDrafts()[0].reps).toBe(6);
    onUpdateSet.mockClear();
    act(() => result.current.handleToggleUnit(set));
    expect(onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ reps: 6, weightUnit: "lbs" }));
  });
});
});

describe("useSetDrafts (part 2)", () => {
const matchMediaMock = () => ({
  matches: true,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(matchMediaMock));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("useSetDrafts", () => {
const session = {
    id: "s1",
    sets: [{ id: "set1", exercise_id: "ex1", reps: 8, weight: 80, weight_unit: "kg", rir: 2 }],
  };

it("holds and commits reps, weight, RIR and unit drafts", async () => {
    const onUpdateSet = vi.fn().mockResolvedValue(session);
    const { result } = renderHook(() => useSetDrafts({
      session: session as never,
      onUpdateSet,
      userScale: "rir",
    }));
    const set = session.sets[0] as never;
    expect(result.current.repsFor(set)).toBe(8);
    act(() => result.current.handleSetChange("missing", "reps", "5"));
    act(() => result.current.handleSetChange("set1", "reps", "10"));
    expect(result.current.repDrafts.set1).toBe("10");
    expect(result.current.repsFor(set)).toBe(10);
    let reps: number | null = null;
    act(() => {
      reps = result.current.commitReps("set1");
    });
    expect(reps).toBe(10);
    expect(onUpdateSet).toHaveBeenCalledWith("s1", "set1", {
      reps: 10, weight: 80, weightUnit: "kg", rir: 2,
    });
    expect(result.current.flushRepDrafts()[0].reps).toBe(10);
    act(() => result.current.handleSetChange("missing2", "reps", "1"));
    expect(result.current.commitReps("none")).toBeNull();

    onUpdateSet.mockClear();
    act(() => result.current.draftWeight("set1", "bad"));
    act(() => result.current.commitWeight("set1"));
    expect(result.current.weightDrafts.set1).toBeUndefined();
    expect(onUpdateSet).not.toHaveBeenCalled();
    act(() => result.current.draftWeight("set1", "80"));
    act(() => result.current.commitWeight("set1"));
    expect(onUpdateSet).not.toHaveBeenCalled();
    act(() => result.current.draftWeight("set1", "90"));
    act(() => result.current.commitWeight("set1"));
    expect(onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ weight: 90 }));

    onUpdateSet.mockClear();
    act(() => result.current.handleSetChange("set1", "rir", 1, "rpe"));
    expect(onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ rir: 1, effortScale: "rpe" }));
    onUpdateSet.mockClear();
    act(() => result.current.handleSetChange("set1", "rir", null));
    expect(onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ rir: null, effortScale: "rir" }));

    onUpdateSet.mockClear();
    act(() => result.current.handleToggleUnit(session.sets[0] as never));
    expect(onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ weightUnit: "lbs" }));

    act(() => result.current.handleSetChange("set1", "reps", "7"));
    onUpdateSet.mockClear();
    act(() => result.current.handleToggleUnit(session.sets[0] as never));
    expect(onUpdateSet).toHaveBeenCalledTimes(2);
  });
  });
});
