import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { type SessionFlowArgs, useSessionFlow } from "../useSessionFlow";

const hooks = vi.hoisted(() => ({
  useExerciseCrud: vi.fn((...args: unknown[]) => { void args; return { crud: true }; }),
  useHistoryActions: vi.fn((...args: unknown[]) => { void args; return { history: true }; }),
  useListExercises: vi.fn((...args: unknown[]) => { void args; return { lists: true, handleAddExerciseToList: vi.fn() }; }),
  useSessionActions: vi.fn((...args: unknown[]) => { void args; return { session: true }; }),
}));

vi.mock("../../hooks/index", () => hooks);

const makeArgs = (): SessionFlowArgs =>
  ({
    authenticated: true,
    user: { id: "u1" },
    goLogin: vi.fn(),
    allSessions: [],
    setAllSessions: vi.fn(),
    setSessionTick: vi.fn(),
    workoutLists: [],
    setWorkoutLists: vi.fn(),
    exercises: [],
    setExercises: vi.fn(),
    saveJournalScroll: vi.fn(),
    setSelected: vi.fn(),
    selectedExercise: null,
    setSelectedExercise: vi.fn(),
    setView: vi.fn(),
    setPostFinishGuard: vi.fn(),
    streakReturnView: "home",
    setStreakSnapshot: vi.fn(),
    setStreakReturnView: vi.fn(),
    reportPkFinish: vi.fn(),
    showError: vi.fn(),
    translate: vi.fn(),
    activeSession: null,
    activeSessionList: null,
    setActiveSession: vi.fn(),
    setActiveSessionList: vi.fn(),
    setNudgeStarted: vi.fn(),
    setInactiveNudge: vi.fn(),
    setFinishAttempted: vi.fn(),
    enqueueMeme: vi.fn(),
    flushPendingMutations: vi.fn(),
    hasFailedMutations: vi.fn(),
    resetMutations: vi.fn(),
    pkResultMatchId: null,
    replaceList: vi.fn(),
    saveTarget: null,
    setSaveTarget: vi.fn(),
    setEditingListId: vi.fn(),
    openPlannerExercises: vi.fn(),
  }) as SessionFlowArgs;

describe("useSessionFlow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("wires history, session, list and exercise hooks together", () => {
    const args = makeArgs();
    const { result } = renderHook(() => useSessionFlow(args));

    expect(result.current).toEqual({
      history: { history: true },
      session: { session: true },
      listActions: { lists: true, handleAddExerciseToList: expect.any(Function) },
      exerciseCrud: { crud: true },
    });
    expect(hooks.useHistoryActions).toHaveBeenCalledWith(
      expect.objectContaining({
        allSessions: args.allSessions,
        reportPkFinish: args.reportPkFinish,
        translate: args.translate,
      }),
    );
    expect(hooks.useSessionActions).toHaveBeenCalledWith(
      expect.objectContaining({
        authenticated: true,
        activeSession: null,
        pkResultMatchId: null,
      }),
    );
    expect(hooks.useListExercises).toHaveBeenCalledWith(
      expect.objectContaining({
        workoutLists: args.workoutLists,
        saveTarget: null,
        openPlannerExercises: args.openPlannerExercises,
      }),
    );
    expect(hooks.useExerciseCrud).toHaveBeenCalledWith(
      expect.objectContaining({
        addExerciseToList: expect.any(Function),
        setExercises: args.setExercises,
      }),
    );
    const crudOptions = hooks.useExerciseCrud.mock.calls[0]?.[0] as { addExerciseToList: unknown };
    expect(crudOptions.addExerciseToList).toBe(result.current.listActions.handleAddExerciseToList);
  });
});
