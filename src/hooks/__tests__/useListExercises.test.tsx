import { type Dispatch, type SetStateAction,useState } from "react"

import { act, fireEvent, render, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PickBanner } from "../../components/molecules/PickBanner/PickBanner"
import { useListExercises } from "../useListExercises"

import "../../utils/i18n"

import type { Exercise, WorkoutList, WorkoutListExercise } from "../../types/index"

const mocks = vi.hoisted(() => ({
  addExerciseToList: vi.fn(),
  removeExerciseFromList: vi.fn(),
  reorderWorkoutListExercises: vi.fn(),
  updateWorkoutExerciseSettings: vi.fn(),
}));

vi.mock("../../lib/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/index")>();
  return {
    ...actual,
    addExerciseToList: (...args: unknown[]) => mocks.addExerciseToList(...args),
    removeExerciseFromList: (...args: unknown[]) => mocks.removeExerciseFromList(...args),
    reorderWorkoutListExercises: (...args: unknown[]) => mocks.reorderWorkoutListExercises(...args),
    updateWorkoutExerciseSettings: (...args: unknown[]) => mocks.updateWorkoutExerciseSettings(...args),
  };
});

/** Minimal app shell around the hook and the real pick banner. */
const Harness = ({
  setView,
  setEditingListId,
}: {
  setView: Dispatch<SetStateAction<string>>
  setEditingListId: Dispatch<SetStateAction<string | null>>
}) => {
  const flow = useListExercises({
    authenticated: true,
    goLogin: vi.fn(),
    workoutLists: [{ id: "l1", name: "Push", exercises: [] }] as never,
    setWorkoutLists: vi.fn(),
    replaceList: vi.fn(),
    saveTarget: null,
    setSaveTarget: vi.fn(),
    selectedExercise: null,
    setSelectedExercise: vi.fn(),
    showError: vi.fn(),
    translate: (key: string) => key,
    setView,
    setEditingListId,
    openPlannerExercises: vi.fn(),
  })

  return (
    <>
      <button type="button" onClick={() => flow.handleEditAddExercise({ id: "l1", name: "Push" })}>
        start add
      </button>
      {flow.pendingAddList ? (
        <PickBanner
          listName={flow.pendingAddList.name}
          exerciseCount={flow.pendingAddExerciseIds.size}
          onDone={flow.handleFinishAddExercise}
          onCancel={flow.handleCancelAddExercise}
        />
      ) : null}
    </>
  )
}

describe("finish add-exercise flow", () => {
  it("removes the pick banner when Done is clicked and returns to workouts", () => {
    const pushSpy = vi.spyOn(window.history, "pushState")
    const goSpy = vi.spyOn(window.history, "go")
    const setView = vi.fn()
    const setEditingListId = vi.fn()
    const { container } = render(
      <Harness setView={setView} setEditingListId={setEditingListId} />,
    )

    fireEvent.click(container.querySelector("button") as HTMLButtonElement)
    expect(container.querySelector(".pick-banner")).toBeInTheDocument()

    const done = container.querySelector(".pick-banner-actions button") as HTMLButtonElement
    fireEvent.click(done)

    expect(container.querySelector(".pick-banner")).toBeNull()
    expect(setView).toHaveBeenCalledWith("workouts")
    expect(setEditingListId).toHaveBeenCalledWith(null)
    expect(pushSpy).not.toHaveBeenCalled()
    expect(goSpy).not.toHaveBeenCalled()
  })
})

const makeExercise = (
  id: string,
  overrides: Partial<WorkoutListExercise> = {},
): WorkoutListExercise => ({
  id,
  name: `Ex ${id}`,
  restSecs: 60,
  restEnabled: true,
  rirEnabled: false,
  prescribedSets: null,
  prescribedReps: null,
  ...overrides,
});

const makeList = (
  id = "l1",
  exercises: WorkoutListExercise[] = [makeExercise("e1"), makeExercise("e2")],
): WorkoutList => ({
  id,
  name: `List ${id}`,
  exercises,
});

const makePlainExercise = (id = "e1"): Exercise => ({ id, name: `Ex ${id}` });

const makeArgs = (overrides: Partial<Parameters<typeof useListExercises>[0]> = {}) => ({
  authenticated: true,
  goLogin: vi.fn(),
  workoutLists: [makeList("l1")],
  setWorkoutLists: vi.fn(),
  replaceList: vi.fn(),
  saveTarget: null as Exercise | null,
  setSaveTarget: vi.fn(),
  selectedExercise: null as Exercise | null,
  setSelectedExercise: vi.fn(),
  showError: vi.fn(),
  translate: (key: string) => `tr:${key}`,
  setView: vi.fn(),
  setEditingListId: vi.fn(),
  openPlannerExercises: vi.fn(),
  ...overrides,
});

const renderStateful = (
  initialLists: WorkoutList[],
  overrides: Partial<Parameters<typeof useListExercises>[0]> = {},
) => {
  const args = makeArgs({ workoutLists: initialLists, ...overrides });
  const view = renderHook(
    ({ lists }: { lists: WorkoutList[] }) => {
      const [currentLists, setCurrentLists] = useState(lists);
      const flow = useListExercises({
        ...args,
        workoutLists: currentLists,
        setWorkoutLists: setCurrentLists,
      });
      return { ...flow, lists: currentLists };
    },
    { initialProps: { lists: initialLists } },
  );
  return { ...view, args };
};

beforeEach(() => {
  mocks.addExerciseToList.mockReset();
  mocks.removeExerciseFromList.mockReset();
  mocks.reorderWorkoutListExercises.mockReset();
  mocks.updateWorkoutExerciseSettings.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useListExercises uncovered paths", () => {
  it("handles add flow navigation, pending ids and list misses", () => {
    const args = makeArgs();
    const { result } = renderHook(() => useListExercises(args));

    expect(result.current.pendingAddExerciseIds.size).toBe(0);

    act(() => result.current.handleStartAddExercise({ id: "l1", name: null }));
    expect(result.current.pendingAddList).toEqual({ id: "l1", name: "" });
    expect(args.openPlannerExercises).toHaveBeenCalled();
    expect(args.setSelectedExercise).toHaveBeenLastCalledWith(null);
    expect([...result.current.pendingAddExerciseIds]).toEqual(["e1", "e2"]);

    act(() => result.current.setPendingAddList({ id: "ghost", name: "Ghost" }));
    expect(result.current.pendingAddExerciseIds.size).toBe(0);

    act(() => result.current.handleEditWorkout(makeList("l2")));
    expect(args.setEditingListId).toHaveBeenLastCalledWith("l2");

    act(() => result.current.handleCloseEditWorkout());
    expect(args.setEditingListId).toHaveBeenLastCalledWith(null);

    act(() => result.current.handleEditAddExercise({ id: "l1", name: "Push" }));
    expect(result.current.pendingAddList).toEqual({ id: "l1", name: "Push" });

    act(() => result.current.handleCancelAddExercise());
    expect(result.current.pendingAddList).toBeNull();
    expect(args.setEditingListId).toHaveBeenLastCalledWith(null);
  });

  it("updates exercise settings and merges server replies", async () => {
    const initial = [
      makeList("l1"),
      makeList("l2", [makeExercise("e9")]),
    ];
    const { result } = renderStateful(initial);
    mocks.updateWorkoutExerciseSettings.mockImplementationOnce(
      async (listId: unknown, exerciseId: unknown, settings: unknown) => ({
        id: String(listId),
        name: "Push",
        exercises: [
          { ...makeExercise(String(exerciseId)), ...(settings as object) },
        ],
      }),
    );

    let updated: WorkoutList | null = null;
    await act(async () => {
      updated = await result.current.handleUpdateWorkoutSettings(
        "l1",
        "e1",
        { restSecs: 120, rirEnabled: true },
      );
    });
    expect(updated).not.toBeNull();
    expect(result.current.lists.find((l) => l.id === "l1")?.exercises).toEqual([
      makeExercise("e1", { restSecs: 120, rirEnabled: true }),
      makeExercise("e2"),
    ]);
    expect(result.current.lists.find((l) => l.id === "l2")?.exercises).toEqual([
      makeExercise("e9"),
    ]);

    mocks.updateWorkoutExerciseSettings.mockResolvedValueOnce(null);
    await act(async () => {
      updated = await result.current.handleUpdateWorkoutSettings(
        "l1",
        "e1",
        { restSecs: 90 },
      );
    });
    expect(updated).toBeNull();

    mocks.updateWorkoutExerciseSettings.mockResolvedValueOnce({
      id: "l1",
      name: "Push",
      exercises: [makeExercise("e2")],
    });
    await act(async () => {
      updated = await result.current.handleUpdateWorkoutSettings(
        "l1",
        "e1",
        { restEnabled: false },
      );
    });
    expect(updated).not.toBeNull();
  });

  it("keeps the newest pending settings save and ignores stale replies", async () => {
    let resolveFirst: (value: WorkoutList) => void = () => {};
    let resolveSecond: (value: WorkoutList) => void = () => {};
    const firstPromise = new Promise<WorkoutList>((resolve) => {
      resolveFirst = resolve;
    });
    const secondPromise = new Promise<WorkoutList>((resolve) => {
      resolveSecond = resolve;
    });
    mocks.updateWorkoutExerciseSettings
      .mockImplementationOnce(() => firstPromise)
      .mockImplementationOnce(() => secondPromise);

    const { result } = renderStateful([
      makeList("l1", [makeExercise("e1", { restSecs: 60, rirEnabled: false })]),
    ]);
    let first!: Promise<WorkoutList | null>;
    let second!: Promise<WorkoutList | null>;
    act(() => {
      first = result.current.handleUpdateWorkoutSettings(
        "l1",
        "e1",
        { restSecs: 90 },
      );
      second = result.current.handleUpdateWorkoutSettings(
        "l1",
        "e1",
        { restSecs: 120, rirEnabled: true },
      );
    });

    const replyExercise = makeExercise("e1", { restSecs: 120 });
    delete (replyExercise as Partial<WorkoutListExercise>).rirEnabled;
    const secondReply = {
      id: "l1",
      name: "Push",
      exercises: [replyExercise],
    };
    await act(async () => {
      resolveSecond(secondReply);
      expect(await second).toEqual(secondReply);
    });
    const firstReply = {
      id: "l1",
      name: "Push",
      exercises: [makeExercise("e1", { restSecs: 90 })],
    };
    await act(async () => {
      resolveFirst(firstReply);
      expect(await first).toEqual(firstReply);
    });
    expect(result.current.lists[0]?.exercises[0]).toMatchObject({
      restSecs: 120,
      rirEnabled: true,
    });
  });

  it("rolls back settings after a failed save", async () => {
    const error = new Error("settings failed");
    mocks.updateWorkoutExerciseSettings.mockRejectedValueOnce(error);
    const { result, args } = renderStateful([
      makeList("l1", [makeExercise("e1", { restSecs: 60, rirEnabled: false })]),
    ]);

    let updated: WorkoutList | null = null;
    await act(async () => {
      updated = await result.current.handleUpdateWorkoutSettings(
        "l1",
        "e1",
        { restSecs: 120, rirEnabled: true },
      );
    });
    expect(updated).toBeNull();
    expect(result.current.lists[0]?.exercises[0]).toMatchObject({
      restSecs: 60,
      rirEnabled: false,
    });
    expect(args.showError).toHaveBeenCalledWith("tr:errors.updateRest");
    expect(console.error).toHaveBeenCalledWith(error);
  });

  it("skips rollback when an older settings save fails while a newer one is pending", async () => {
    let rejectFirst: (reason: Error) => void = () => {};
    let resolveSecond: (value: WorkoutList) => void = () => {};
    const firstPromise = new Promise<WorkoutList>((_, reject) => {
      rejectFirst = reject;
    });
    const secondPromise = new Promise<WorkoutList>((resolve) => {
      resolveSecond = resolve;
    });
    mocks.updateWorkoutExerciseSettings
      .mockImplementationOnce(() => firstPromise)
      .mockImplementationOnce(() => secondPromise);

    const { result, args } = renderStateful([
      makeList("l1", [makeExercise("e1", { restSecs: 60 })]),
    ]);
    let first!: Promise<WorkoutList | null>;
    let second!: Promise<WorkoutList | null>;
    act(() => {
      first = result.current.handleUpdateWorkoutSettings(
        "l1",
        "e1",
        { restSecs: 90 },
      );
      second = result.current.handleUpdateWorkoutSettings(
        "l1",
        "e1",
        { restSecs: 120 },
      );
    });

    await act(async () => {
      rejectFirst(new Error("older failed"));
      expect(await first).toBeNull();
    });
    expect(result.current.lists[0]?.exercises[0]?.restSecs).toBe(120);
    expect(args.showError).toHaveBeenCalledWith("tr:errors.updateRest");

    const secondReply = {
      id: "l1",
      name: "Push",
      exercises: [makeExercise("e1", { restSecs: 120 })],
    };
    await act(async () => {
      resolveSecond(secondReply);
      expect(await second).toEqual(secondReply);
    });
    expect(result.current.lists[0]?.exercises[0]?.restSecs).toBe(120);
  });

  it("handles add-to-list replies and errors", async () => {
    const args = makeArgs();
    const { result } = renderHook(() => useListExercises(args));
    const updated = makeList("l1", [makeExercise("e1")]);

    mocks.addExerciseToList.mockResolvedValueOnce(updated);
    let reply: WorkoutList | null = null;
    await act(async () => {
      reply = await result.current.handleAddExerciseToList("l1", "e1");
    });
    expect(reply).toEqual(updated);
    expect(args.replaceList).toHaveBeenCalledWith(updated);

    mocks.addExerciseToList.mockResolvedValueOnce(null);
    await act(async () => {
      reply = await result.current.handleAddExerciseToList("l1", "e1");
    });
    expect(reply).toBeNull();

    const error = new Error("add failed");
    mocks.addExerciseToList.mockRejectedValueOnce(error);
    await act(async () => {
      reply = await result.current.handleAddExerciseToList("l1", "e1");
    });
    expect(reply).toBeNull();
    expect(args.showError).toHaveBeenCalledWith("tr:errors.addExercise");
    expect(console.error).toHaveBeenCalledWith(error);
  });

  it("reorders exercises and rolls back both error forms", async () => {
    const initial = [
      makeList("l1", [makeExercise("e1"), makeExercise("e2")]),
      makeList("l2", [makeExercise("e9")]),
    ];
    const { result, args } = renderStateful(initial);
    mocks.reorderWorkoutListExercises.mockResolvedValueOnce({});

    await act(async () => {
      await result.current.handleReorderExercises("l1", ["e2", "e1", "missing"]);
    });
    expect(result.current.lists[0]?.exercises.map((ex) => ex.id)).toEqual(["e2", "e1"]);
    expect(result.current.lists[1]?.exercises.map((ex) => ex.id)).toEqual(["e9"]);
    expect(mocks.reorderWorkoutListExercises).toHaveBeenCalledWith(
      "l1",
      ["e2", "e1", "missing"],
    );

    mocks.reorderWorkoutListExercises.mockRejectedValueOnce(new Error("reorder failed"));
    await act(async () => {
      await result.current.handleReorderExercises("l1", ["e1", "e2"]);
    });
    expect(result.current.lists[0]?.exercises.map((ex) => ex.id)).toEqual(["e2", "e1"]);
    expect(args.showError).toHaveBeenLastCalledWith("reorder failed");

    mocks.reorderWorkoutListExercises.mockRejectedValueOnce("no message");
    await act(async () => {
      await result.current.handleReorderExercises("l1", ["e1", "e2"]);
    });
    expect(result.current.lists[0]?.exercises.map((ex) => ex.id)).toEqual(["e2", "e1"]);
    expect(args.showError).toHaveBeenLastCalledWith("tr:errors.updateRest");
    expect(console.error).toHaveBeenCalled();
  });

  it("handles direct saves with auth checks, guards and both list names", async () => {
    const unauthArgs = makeArgs({
      authenticated: false,
      selectedExercise: makePlainExercise("e1"),
    });
    const { result: unauth } = renderHook(() => useListExercises(unauthArgs));
    await act(async () => {
      await unauth.current.handleSaveDirect();
    });
    expect(unauthArgs.goLogin).toHaveBeenCalled();
    expect(mocks.addExerciseToList).not.toHaveBeenCalled();

    const base = makeArgs({ selectedExercise: makePlainExercise("e1") });
    const { result, rerender } = renderHook(
      (props: typeof base) => useListExercises(props),
      { initialProps: base },
    );
    await act(async () => {
      await result.current.handleSaveDirect();
    });
    expect(mocks.addExerciseToList).not.toHaveBeenCalled();

    act(() => result.current.setPendingAddList({ id: "l1", name: "Picker" }));
    rerender({ ...base, selectedExercise: null });
    await act(async () => {
      await result.current.handleSaveDirect();
    });
    expect(mocks.addExerciseToList).not.toHaveBeenCalled();

    rerender(base);
    mocks.addExerciseToList.mockResolvedValueOnce({
      id: "l1",
      name: "",
      exercises: [],
    });
    await act(async () => {
      await result.current.handleSaveDirect();
    });
    expect(result.current.pendingAddList).toEqual({ id: "l1", name: "Picker" });

    mocks.addExerciseToList.mockResolvedValueOnce({
      id: "l1",
      name: "Server",
      exercises: [],
    });
    await act(async () => {
      await result.current.handleSaveDirect();
    });
    expect(result.current.pendingAddList).toEqual({ id: "l1", name: "Server" });

    mocks.addExerciseToList.mockResolvedValueOnce(null);
    await act(async () => {
      await result.current.handleSaveDirect();
    });
    expect(result.current.pendingAddList).toEqual({ id: "l1", name: "Server" });
  });

  it("handles card save auth checks, missing lists and duplicate taps", async () => {
    const unauthArgs = makeArgs({ authenticated: false });
    const { result: unauth } = renderHook(() => useListExercises(unauthArgs));
    const e1 = makePlainExercise("e1");
    await act(async () => {
      await unauth.current.handleCardSave(e1);
    });
    expect(unauthArgs.goLogin).toHaveBeenCalled();

    const args = makeArgs({
      workoutLists: [makeList("l1", [makeExercise("e1")])],
    });
    const { result } = renderHook(() => useListExercises(args));

    await act(async () => {
      await result.current.handleCardSave(e1);
    });
    expect(args.setSaveTarget).toHaveBeenLastCalledWith(e1);

    act(() => result.current.setPendingAddList({ id: "ghost", name: "Ghost" }));
    await act(async () => {
      await result.current.handleCardSave(e1);
    });
    expect(args.setSaveTarget).toHaveBeenLastCalledWith(e1);

    act(() => result.current.setPendingAddList({ id: "l1", name: "Push" }));
    expect([...result.current.pendingAddExerciseIds]).toEqual(["e1"]);

    let resolveAdd: (value: WorkoutList) => void = () => {};
    const pendingAdd = new Promise<WorkoutList>((resolve) => {
      resolveAdd = resolve;
    });
    mocks.addExerciseToList.mockImplementationOnce(() => pendingAdd);
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.handleCardSave(makePlainExercise("e4"));
      second = result.current.handleCardSave(makePlainExercise("e4"));
    });
    await act(async () => {
      resolveAdd({ id: "l1", name: "Push", exercises: [] });
      await first;
      await second;
    });
    expect(mocks.addExerciseToList).toHaveBeenCalledTimes(1);
  });

  it("toggles card saves with remove and add results", async () => {
    const e1 = makePlainExercise("e1");
    const args = makeArgs({
      workoutLists: [makeList("l1", [makeExercise("e1")])],
    });
    const { result } = renderHook(() => useListExercises(args));
    act(() => result.current.setPendingAddList({ id: "l1", name: "Push" }));

    const removed = makeList("l1", [makeExercise("e2")]);
    mocks.removeExerciseFromList.mockResolvedValueOnce(removed);
    await act(async () => {
      await result.current.handleCardSave(e1);
    });
    expect(args.replaceList).toHaveBeenLastCalledWith(removed);

    (args.replaceList as unknown as ReturnType<typeof vi.fn>).mockClear();
    mocks.removeExerciseFromList.mockResolvedValueOnce(null);
    await act(async () => {
      await result.current.handleCardSave(e1);
    });
    expect(args.replaceList).not.toHaveBeenCalled();

    const removeError = new Error("remove failed");
    mocks.removeExerciseFromList.mockRejectedValueOnce(removeError);
    await act(async () => {
      await result.current.handleCardSave(e1);
    });
    expect(args.showError).toHaveBeenLastCalledWith("tr:errors.removeExercise");
    expect(console.error).toHaveBeenCalledWith(removeError);

    const addedFallback = { id: "l1", name: "", exercises: [] };
    mocks.addExerciseToList.mockResolvedValueOnce(addedFallback);
    await act(async () => {
      await result.current.handleCardSave(makePlainExercise("e2"));
    });
    expect(args.replaceList).toHaveBeenLastCalledWith(addedFallback);
    expect(result.current.pendingAddList).toEqual({ id: "l1", name: "Push" });

    const addedNamed = { id: "l1", name: "Server", exercises: [] };
    mocks.addExerciseToList.mockResolvedValueOnce(addedNamed);
    await act(async () => {
      await result.current.handleCardSave(makePlainExercise("e3"));
    });
    expect(result.current.pendingAddList).toEqual({ id: "l1", name: "Server" });

    (args.replaceList as unknown as ReturnType<typeof vi.fn>).mockClear();
    mocks.addExerciseToList.mockResolvedValueOnce(null);
    await act(async () => {
      await result.current.handleCardSave(makePlainExercise("e4"));
    });
    expect(args.replaceList).not.toHaveBeenCalled();

    const addError = new Error("card add failed");
    mocks.addExerciseToList.mockRejectedValueOnce(addError);
    await act(async () => {
      await result.current.handleCardSave(makePlainExercise("e5"));
    });
    expect(args.showError).toHaveBeenLastCalledWith("tr:errors.addExercise");
    expect(console.error).toHaveBeenCalledWith(addError);
  });

  it("handles add-to-list and remove-exercise actions", async () => {
    const unauthArgs = makeArgs({
      authenticated: false,
      saveTarget: makePlainExercise("e1"),
    });
    const { result: unauth } = renderHook(() => useListExercises(unauthArgs));
    await act(async () => {
      await unauth.current.handleAddToList("l1");
    });
    expect(unauthArgs.goLogin).toHaveBeenCalled();

    const args = makeArgs();
    const { result } = renderHook(() => useListExercises(args));
    await act(async () => {
      await result.current.handleAddToList("l1");
    });
    expect(mocks.addExerciseToList).not.toHaveBeenCalled();

    const targetArgs = makeArgs({ saveTarget: makePlainExercise("e1") });
    const { result: target } = renderHook(() => useListExercises(targetArgs));
    const updated = makeList("l1", [makeExercise("e1")]);

    mocks.addExerciseToList.mockResolvedValueOnce(updated);
    await act(async () => {
      await target.current.handleAddToList("l1");
    });
    expect(targetArgs.replaceList).toHaveBeenCalledWith(updated);

    (targetArgs.replaceList as unknown as ReturnType<typeof vi.fn>).mockClear();
    mocks.addExerciseToList.mockResolvedValueOnce(null);
    await act(async () => {
      await target.current.handleAddToList("l1");
    });
    expect(targetArgs.replaceList).not.toHaveBeenCalled();

    const addError = new Error("target add failed");
    mocks.addExerciseToList.mockRejectedValueOnce(addError);
    await act(async () => {
      await target.current.handleAddToList("l1");
    });
    expect(targetArgs.showError).toHaveBeenLastCalledWith("tr:errors.addExercise");
    expect(console.error).toHaveBeenCalledWith(addError);

    mocks.removeExerciseFromList.mockResolvedValueOnce(updated);
    await act(async () => {
      await target.current.handleRemoveExercise("l1", "e1");
    });
    expect(targetArgs.replaceList).toHaveBeenLastCalledWith(updated);

    (targetArgs.replaceList as unknown as ReturnType<typeof vi.fn>).mockClear();
    mocks.removeExerciseFromList.mockResolvedValueOnce(null);
    await act(async () => {
      await target.current.handleRemoveExercise("l1", "e1");
    });
    expect(targetArgs.replaceList).not.toHaveBeenCalled();

    const removeError = new Error("direct remove failed");
    mocks.removeExerciseFromList.mockRejectedValueOnce(removeError);
    await act(async () => {
      await target.current.handleRemoveExercise("l1", "e1");
    });
    expect(targetArgs.showError).toHaveBeenLastCalledWith("tr:errors.removeExercise");
    expect(console.error).toHaveBeenCalledWith(removeError);
  });
});
