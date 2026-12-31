import { act, cleanup,renderHook } from "@testing-library/react";
import type {  ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useWorkoutSession } from "../organisms/WorkoutSessionView/useWorkoutSession";

import "../../utils/i18n";

const mediaQuery = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

const mediaQuery_14 = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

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

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  proposePkExercise: vi.fn(),
  readyPkMatch: vi.fn(),
  usePkMatch: vi.fn(),
  useLeaveGuard: vi.fn(),
  useAppRouting: vi.fn(),
  useGuardedNavigation: vi.fn(),
  useSessionFlow: vi.fn(),
  useSocialFlow: vi.fn(),
}));

const makeMatchMedia = () =>
  vi.fn(() => ({
    matches: true,
    media: "",
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  }));

vi.mock("../atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
  HoldToDeleteButton: ({
    onConfirm,
    children,
    ariaLabel,
  }: {
    onConfirm?: () => unknown;
    children?: ReactNode;
    ariaLabel?: string;
  }) => (
    <button type="button" aria-label={ariaLabel} onClick={() => void onConfirm?.()}>
      {children}
    </button>
  ),
}));

vi.mock("../../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib")>();
  return { ...actual, login: (...args: unknown[]) => mocks.login(...args) };
});

vi.mock("../../lib/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/index")>();
  return {
    ...actual,
    proposePkExercise: (...args: unknown[]) => mocks.proposePkExercise(...args),
    readyPkMatch: (...args: unknown[]) => mocks.readyPkMatch(...args),
  };
});

vi.mock("../../hooks/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../hooks/index")>();
  return {
    ...actual,
    usePkMatch: (...args: unknown[]) => mocks.usePkMatch(...args),
    useLeaveGuard: (...args: unknown[]) => mocks.useLeaveGuard(...args),
  };
});

vi.mock("../../app/useAppRouting", () => ({ useAppRouting: (...args: unknown[]) => mocks.useAppRouting(...args) }));

vi.mock("../../app/useGuardedNavigation", () => ({
  useGuardedNavigation: (...args: unknown[]) => mocks.useGuardedNavigation(...args),
}));

vi.mock("../../app/useSessionFlow", () => ({ useSessionFlow: (...args: unknown[]) => mocks.useSessionFlow(...args) }));

vi.mock("../../app/useSocialFlow", () => ({ useSocialFlow: (...args: unknown[]) => mocks.useSocialFlow(...args) }));

vi.mock("../organisms/PkMatchView/PkMatchView", () => ({
  PkMatchView: (props: {
    onRespond: (accept: boolean) => void;
    onOpenExercisePicker: () => void;
    onCancel: () => void;
    onReady: () => void;
    onBack: () => void;
  }) => (
    <div>
      <button type="button" onClick={() => props.onRespond(true)}>accept</button>
      <button type="button" onClick={() => props.onRespond(false)}>decline</button>
      <button type="button" onClick={props.onOpenExercisePicker}>picker</button>
      <button type="button" onClick={props.onReady}>ready</button>
      <button type="button" onClick={props.onCancel}>cancel</button>
      <button type="button" onClick={props.onBack}>back</button>
    </div>
  ),
}));

vi.mock("../organisms/EditWorkoutView/EditWorkoutView", () => ({
  EditWorkoutView: ({ effortScale }: { effortScale: string }) => (
    <div data-testid="edit-workout" data-effort={effortScale} />
  ),
}));

vi.mock("../molecules/LeavePrompt/LeavePrompt", () => ({
  LeavePrompt: (props: { postFinish?: boolean; addFlow?: boolean }) => (
    <div data-testid="leave-prompt" data-post={String(props.postFinish)} data-add={String(props.addFlow)} />
  ),
}));



describe("useWorkoutSession part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("final simple branch coverage", () => {
it("ignores Rest start without a rest owner", () => {
    const { result } = renderHook(() =>
      useWorkoutSession({
        list: { id: "l1", name: "Empty", exercises: [] } as never,
        session: { id: "s1", sets: [] } as never,
        effortScale: "rir",
        onLogSet: vi.fn() as never,
        onUpdateSet: vi.fn() as never,
        onDeleteSet: vi.fn() as never,
      }),
    );
    act(() => result.current.handleRestStart());
    expect(result.current.restingEx).toEqual({});
  });
  });
});

describe("useWorkoutSession part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery_14));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("coverage remaining targets", () => {
it("ignores RestTimer start when no rest owner exists", () => {
    const session = { id: "s1", sets: [] };
    const list = { id: "l1", name: "Push", exercises: [] };
    const { result } = renderHook(() =>
      useWorkoutSession({
        list: list as never,
        session: session as never,
        effortScale: "rir",
        onLogSet: vi.fn(async () => session as never),
        onUpdateSet: vi.fn(async () => session as never),
        onDeleteSet: vi.fn(async () => session as never),
      }),
    );
    act(() => result.current.handleRestStart());
    expect(result.current.restOwner).toBeNull();
  });
  });
});

describe("useWorkoutSession part 3", () => {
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

  describe("useWorkoutSession", () => {
const list = {
    id: "l1",
    name: "Push",
    exercises: [
      { id: "ex1", name: "Bench", restSecs: 90, restEnabled: true },
      { id: "ex2", name: "Row", restSecs: 60, restEnabled: false },
    ],
  };

const session = {
    id: "s1",
    sets: [{ id: "set1", exercise_id: "ex1", reps: 5, weight: 60, weight_unit: "kg", rir: 2 }],
  };

it("tracks sets, navigation, rest owner and timer API", async () => {
    const onLogSet = vi.fn().mockResolvedValue({ ...session, sets: [...session.sets, { id: "set2" }] });
    const onUpdateSet = vi.fn().mockResolvedValue(session);
    const onDeleteSet = vi.fn().mockResolvedValue(session);
    const { result } = renderHook(() => useWorkoutSession({
      list: list as never,
      session: session as never,
      effortScale: "rir",
      defaultWeightUnit: "kg",
      onLogSet,
      onUpdateSet,
      onDeleteSet,
      invalidSetIds: ["set1"],
    }));
    expect(result.current.exercises).toHaveLength(2);
    expect(result.current.current?.id).toBe("ex1");
    expect(result.current.exSets).toHaveLength(1);
    expect(result.current.invalidIds.has("set1")).toBe(true);

    const start = vi.fn(() => true);
    const stop = vi.fn();
    act(() => result.current.registerTimerApi({ start, stop }));

    await act(async () => {
      await result.current.handleAddSet("ex1");
    });
    expect(onLogSet).toHaveBeenCalledWith("s1", "ex1", 2, null, null, "kg", null, "rir");
    expect(result.current.openEx.ex1).toBe(true);

    act(() => result.current.handleFinishSet("ex1"));
    expect(start).toHaveBeenCalledWith({ secs: 90, enabled: true });
    expect(result.current.restingEx.ex1).toBe(true);
    expect(result.current.restOwner?.id).toBe("ex1");
    act(() => result.current.handleRestStart());
    expect(result.current.restingEx.ex1).toBe(true);

    act(() => result.current.handleNext());
    expect(result.current.activeIndex).toBe(1);
    expect(result.current.current?.id).toBe("ex2");
    act(() => result.current.handleNext());
    expect(result.current.activeIndex).toBe(1);

    act(() => result.current.navigateTo(-5));
    expect(result.current.activeIndex).toBe(0);
    act(() => result.current.navigateTo(99));
    expect(result.current.activeIndex).toBe(1);

    await act(async () => {
      await result.current.handleDuplicateSet("ex2");
    });
    expect(onLogSet).toHaveBeenLastCalledWith("s1", "ex2", 1, null, null, "kg", null, "rir");
    act(() => result.current.navigateTo(0));
    await act(async () => {
      await result.current.handleDuplicateSet("ex1");
    });
    expect(onLogSet).toHaveBeenLastCalledWith("s1", "ex1", 2, 5, 60, "kg", 2, "rir");

    await act(async () => {
      await result.current.handleDeleteSet("ex1", "set1");
    });
    expect(onDeleteSet).toHaveBeenCalledWith("s1", "set1");
    expect(stop).toHaveBeenCalled();
    expect(result.current.restOwner).toBeNull();

    act(() => result.current.handleRestFinish());
    onUpdateSet.mockClear();
    act(() => result.current.registerTimerApi(null));
    onLogSet.mockResolvedValueOnce(null);
    await act(async () => {
      await result.current.handleAddSet("ex2");
    });
    await act(async () => {
      await result.current.handleDeleteSet("ex1", "set1");
    });
  });

it("shows the RIR sheet for an existing set and handles timers that do not start", async () => {
    const onLogSet = vi.fn().mockResolvedValue(session);
    const start = vi.fn(() => false);
    const { result, rerender } = renderHook(
      ({ currentSession }) => useWorkoutSession({
        list: list as never,
        session: currentSession as never,
        effortScale: "rpe",
        onLogSet,
        onUpdateSet: vi.fn().mockResolvedValue(session),
        onDeleteSet: vi.fn().mockResolvedValue(session),
      }),
      { initialProps: { currentSession: session } },
    );
    act(() => result.current.setRirSheetSetId("set1"));
    expect(result.current.rirSheetSet?.id).toBe("set1");
    act(() => result.current.setRirSheetSetId("missing"));
    expect(result.current.rirSheetSet).toBeNull();
    act(() => result.current.registerTimerApi({ start }));
    act(() => result.current.handleFinishSet("ex1"));
    expect(result.current.restOwner).toBeNull();
    await act(async () => {
      await result.current.handleDuplicateSet("ex2");
    });
    act(() => result.current.handleRestFinish());
    rerender({ currentSession: session });
    await act(async () => {
      await result.current.handleDuplicateSet("ex1");
    });
  });
  });
});

describe("useWorkoutSession part 4", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", makeMatchMedia());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

  describe("useWorkoutSession fallbacks", () => {
const session = {
    id: "s1",
    sets: [{ id: "set1", exercise_id: "ex1", reps: 5, weight: null, weight_unit: "", rir: undefined }],
  };

const list = {
    id: "l1",
    name: "Push",
    exercises: [
      { id: "ex1", name: "Bench", restSecs: 90, restEnabled: true },
      { id: "ex2", name: "Row", restSecs: 60, restEnabled: false },
    ],
  };

it("handles missing sets, rep drafts, delete guards and rest owners", async () => {
    const onLogSet = vi.fn(async () => session);
    const onUpdateSet = vi.fn(async () => session);
    const onDeleteSet = vi.fn(async (): Promise<unknown> => session);
    const { result, rerender } = renderHook(
      ({ currentList, currentSession }) =>
        useWorkoutSession({
          list: currentList as never,
          session: currentSession as never,
          effortScale: "rir",
          onLogSet: onLogSet as never,
          onUpdateSet: onUpdateSet as never,
          onDeleteSet: onDeleteSet as never,
        }),
      { initialProps: { currentList: list as never, currentSession: session as never } },
    );
    expect(result.current.exercises).toHaveLength(2);
    expect(result.current.exSets).toHaveLength(1);

    const start = vi.fn(() => true);
    const stop = vi.fn(() => {
      throw new Error("stop failed");
    });
    act(() => result.current.registerTimerApi({ start, stop }));

    act(() => result.current.handleSetChange("set1", "reps", "9"));
    await act(async () => {
      await result.current.handleDuplicateSet("ex1");
    });
    expect(onLogSet).toHaveBeenLastCalledWith("s1", "ex1", 2, 9, null, "kg", null, "rir");

    await act(async () => {
      await result.current.handleAddSet("ex1");
    });
    act(() => result.current.handleNext());
    expect(result.current.restingEx.ex1).toBe(true);

    act(() => result.current.handleRestFinish());
    act(() => result.current.handleRestFinish());

    act(() => result.current.handleFinishSet("ex1"));
    await act(async () => {
      await result.current.handleDeleteSet("ex2", "set1");
    });
    expect(stop).toHaveBeenCalled();

    onDeleteSet.mockResolvedValueOnce(null);
    await act(async () => {
      await result.current.handleDeleteSet("ex1", "set1");
    });

    act(() => result.current.handleFinishSet("ex1"));
    act(() => result.current.handleRestFinish());
    expect(result.current.restOwner).toBeNull();

    rerender({ currentList: { id: "l2", name: "Empty" } as never, currentSession: { id: "s2" } as never });
    expect(result.current.exercises).toHaveLength(0);
    expect(result.current.exSets).toHaveLength(0);
  });

it("groups duplicate sets, rolls back a failed duplicate and ends rest without an owner", async () => {
    const session = {
      id: "s1",
      sets: [
        { id: "set1", exercise_id: "ex1", reps: 5, weight: null, weight_unit: "", rir: undefined },
        { id: "set2", exercise_id: "ex1", reps: 6, weight: null, weight_unit: "", rir: undefined },
      ],
    };
    const single = {
      id: "l1",
      name: "Push",
      exercises: [{ id: "ex1", name: "Bench", restSecs: 90, restEnabled: true }],
    };
    const onLogSet = vi.fn(async () => null);
    const { result } = renderHook(() =>
      useWorkoutSession({
        list: single as never,
        session: session as never,
        effortScale: "rir",
        onLogSet: onLogSet as never,
        onUpdateSet: vi.fn(async () => session) as never,
        onDeleteSet: vi.fn(async () => session) as never,
      }),
    );
    expect(result.current.exSets).toHaveLength(2);
    await act(async () => {
      await result.current.handleDuplicateSet("ex1");
    });
    expect(onLogSet).toHaveBeenCalledWith("s1", "ex1", 3, 6, null, "kg", null, "rir");
    expect(result.current.openEx.ex1).toBeFalsy();
    act(() => result.current.handleRestFinish());
  });
  });
});
