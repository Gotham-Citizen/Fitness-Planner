import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { forgetMorphSource } from "../../morph";
import { setCsrfToken } from "../client";
import { addExerciseToList, clearSessionsForList, completeSession, createSession, createWorkoutList, createWorkoutListWithExercises, deleteSession, deleteSet, deleteWeighIn, deleteWorkoutList, fetchAllSessions, fetchSession, fetchSessionsForList, fetchWeighIns, fetchWorkoutLists, findListByNameInsensitive, logSet, logWeighIn, removeExerciseFromList, renameWorkoutList, reorderWorkoutListExercises, setTargetWeight, updateSessionBodyweight, updateSet, updateWorkoutExerciseSettings } from "../workouts";

describe("workouts (part 1)", () => {
beforeEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
  forgetMorphSource();
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  forgetMorphSource();
  delete (document as { startViewTransition?: unknown }).startViewTransition;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("workouts api option branches", () => {
it("accepts an empty prescription object", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ id: "l1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await addExerciseToList("l1", "e1", {});
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(call[1].body));
    expect(body).toEqual({ exerciseId: "e1" });
  });
  });
});

describe("workouts (part 2)", () => {
const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  setCsrfToken(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api workouts", () => {
it("calls workout list endpoints", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ id: "l1" }));
    await fetchWorkoutLists();
    await createWorkoutList("Push", 1);
    await createWorkoutListWithExercises("Push", [{ exerciseId: 1 }]);
    await renameWorkoutList("l1", "New");
    await deleteWorkoutList("l1");
    await addExerciseToList("l1", 1, { restSecs: 90, prescribedSets: 3, prescribedReps: "8-10" });
    await addExerciseToList("l1", 1);
    await removeExerciseFromList("l1", 1);
    await updateWorkoutExerciseSettings("l1", 1, { restSecs: 60 });
    await reorderWorkoutListExercises("l1", [1, 2]);
    expect(fetchMock.mock.calls.length).toBe(10);
    const addBody = JSON.parse(String(fetchMock.mock.calls[5][1]?.body));
    expect(addBody).toEqual({ exerciseId: 1, restSecs: 90, prescribedSets: 3, prescribedReps: "8-10" });
  });

it("finds lists by name case-insensitively", () => {
    const lists = [{ name: "Push Day" }, { name: null }];
    expect(findListByNameInsensitive(lists, " push day ")?.name).toBe("Push Day");
    expect(findListByNameInsensitive(lists, "")).toBeNull();
    expect(findListByNameInsensitive(lists, null)).toBeNull();
    expect(findListByNameInsensitive(null, "push")).toBeNull();
    expect(findListByNameInsensitive(lists, null)).toBeNull();
    expect(findListByNameInsensitive(lists, 42)).toBeNull();
  });

it("calls session and set endpoints", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ id: "s1" }));
    await createSession("l1");
    await fetchSessionsForList("l1");
    await fetchAllSessions();
    await fetchSession("s1");
    await logSet("s1", 1, 1, 10, 50, "kg", null, "rpe");
    await logSet("s1", 1, 2, null, null, "kg");
    await deleteSet("s1", "set1");
    await updateSet("s1", "set1", { reps: 8, weight: 60, weightUnit: "kg", rir: 2, effortScale: "rir" });
    await completeSession("s1");
    await updateSessionBodyweight("s1", 70, "kg");
    await deleteSession("s1");
    await clearSessionsForList("l1");
    expect(fetchMock).toHaveBeenCalledTimes(12);
    const logBody = JSON.parse(String(fetchMock.mock.calls[4][1]?.body));
    expect(logBody).toMatchObject({ exerciseId: 1, setNumber: 1, reps: 10, weight: 50, effortScale: "rpe" });
    const logBody2 = JSON.parse(String(fetchMock.mock.calls[5][1]?.body));
    expect(logBody2).not.toHaveProperty("effortScale");
  });

it("calls weigh-in endpoints", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({}));
    await fetchWeighIns();
    await logWeighIn({ weight: 70, unit: "kg", loggedAt: "2026-01-01" });
    await logWeighIn();
    await deleteWeighIn("w1");
    await setTargetWeight(68);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
  });
});
