import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { usePkFlow } from "../usePkFlow";

const pkArgs = (overrides: Record<string, unknown> = {}) => ({
  pkMatchId: "m1",
  setPkMatchId: vi.fn(),
  pkResultMatchId: null,
  setPkResultMatchId: vi.fn(),
  pkResultReturnView: "workouts",
  setPkResultReturnView: vi.fn(),
  setPkSessionId: vi.fn(),
  pkPick: null,
  setPkPick: vi.fn(),
  startPk: vi.fn(async () => null),
  cancelPk: vi.fn(async () => undefined),
  removePkMatch: vi.fn(async () => undefined),
  respondPk: vi.fn(async () => null),
  refreshPkMatches: vi.fn(async () => []),
  setActiveSession: vi.fn(),
  setActiveSessionList: vi.fn(),
  setView: vi.fn(),
  setSelectedExercise: vi.fn(),
  setPlannerTab: vi.fn(),
  setPostFinishGuard: vi.fn(),
  setStreakSnapshot: vi.fn(),
  showError: vi.fn(),
  translate: vi.fn((key: string) => key),
  ...overrides,
});

describe("usePkFlow flows", () => {
  it("explains an exercise that is already in the pick and stays on the current page", async () => {
    const args = pkArgs({ pkPick: { matchId: "m7", addedIds: ["e1"] } });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { result } = renderHook(() => usePkFlow(args as never));
    await act(async () => {
      await result.current.handleSavePkPick({ id: "e1", name: "Bench" } as never);
    });
    expect(args.showError).toHaveBeenCalledWith("pk.proposeExists");
    expect(args.setSelectedExercise).toHaveBeenCalledWith(null);
    expect(args.setPkPick).not.toHaveBeenCalled();
    expect(args.setView).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
