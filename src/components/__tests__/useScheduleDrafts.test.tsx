import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useScheduleDrafts } from "../organisms/PlanScheduleView/useScheduleDrafts";

import { REST_DAY_VALUE } from "../../lib/schedule";
import "../../utils/i18n";

import type { User } from "../../types/user";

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
  const actual = await importOriginal<typeof import("../../lib/api")>();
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

describe("useScheduleDrafts (part 1)", () => {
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

describe("useScheduleDrafts fallbacks", () => {
const t = (key: string) => key;

it("saves a first schedule from empty state and resets to empty fixed", async () => {
    const onUpdateProfile = vi.fn(async (patch: Record<string, unknown>) => ({
      id: "u1",
      schedule: patch.schedule,
    }));
    const { result } = renderHook(() =>
      useScheduleDrafts({ schedule: undefined, weekStartsOn: 0, onUpdateProfile: onUpdateProfile as never, t }),
    );
    act(() => result.current.resetFixed());
    expect(result.current.fixedDraft).toEqual({});
    await act(async () => {
      await result.current.saveFixedWeek(Number.NaN, null as never);
    });
    expect(onUpdateProfile).toHaveBeenCalledWith({ schedule: { mode: "fixed", weekStartsOn: 0, fixed: {} } });
    await act(async () => {
      await result.current.saveFixedWeek(1, { "1": null, "2": "l2" } as never);
    });
    expect(onUpdateProfile).toHaveBeenLastCalledWith({
      schedule: { mode: "fixed", weekStartsOn: 1, fixed: { "2": "l2" } },
    });
  });

it("edits one loop entry and resets without a saved start date", async () => {
    const schedule = {
      mode: "rotation" as const,
      weekStartsOn: 0,
      rotation: [{ type: "rest" as const }, { type: "rest" as const }],
    };
    const onUpdateProfile = vi.fn(async (patch: Record<string, unknown>) => ({
      id: "u1",
      schedule: patch.schedule,
    }));
    const { result } = renderHook(() => useScheduleDrafts({ schedule, weekStartsOn: 0, onUpdateProfile: onUpdateProfile as never, t }));
    await act(async () => {
      await result.current.changeEntry(0, "l1");
    });
    expect(result.current.rotationDraft).toEqual([{ type: "workout", listId: "l1" }, { type: "rest" }]);
    act(() => result.current.resetRotation());
    expect(result.current.startWeekday).toBe(new Date().getDay());
  });
  });
});

describe("useScheduleDrafts (part 2)", () => {
beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useScheduleDrafts", () => {
const t = vi.fn((key: string) => key);

it("saves fixed weeks and resets drafts", async () => {
    const onUpdateProfile = vi.fn(async (patch: Record<string, unknown>) => ({
      id: "u1",
      schedule: patch.schedule,
    }) as User);
    const schedule = { mode: "fixed" as const, weekStartsOn: 0, fixed: { "1": "l1" } };
    const { result } = renderHook(() => useScheduleDrafts({ schedule, weekStartsOn: 0, onUpdateProfile, t }));
    expect(result.current.fixedDraft).toEqual({ "1": "l1" });
    expect(result.current.fixedDirty).toBe(false);
    act(() => result.current.setFixedDraft({ "1": "l1", "2": "l2" }));
    expect(result.current.fixedDirty).toBe(true);
    await act(async () => {
      expect(await result.current.saveFixedWeek(2, { "2": "l2", "3": "" })).toBe(true);
    });
    expect(onUpdateProfile).toHaveBeenCalledWith({
      schedule: { mode: "fixed", weekStartsOn: 2, fixed: { "2": "l2" } },
    });
    expect(result.current.saving).toBeNull();
    act(() => result.current.resetFixed());
    expect(result.current.fixedDraft).toEqual({ "2": "l2" });
    expect(result.current.error).toBeNull();

    onUpdateProfile.mockRejectedValueOnce(new Error("Failed"));
    await act(async () => {
      expect(await result.current.saveFixedWeek(0, {})).toBe(false);
    });
    expect(result.current.error).toBe("Failed");
    act(() => result.current.clearError());
    expect(result.current.error).toBeNull();

    onUpdateProfile.mockRejectedValueOnce("nope");
    await act(async () => {
      expect(await result.current.saveFixedWeek(0, {})).toBe(false);
    });
    expect(result.current.error).toBe("schedule.failed");
  });

it("edits and resets the rotation loop", async () => {
    const onUpdateProfile = vi.fn(async (patch: Record<string, unknown>) => ({
      id: "u1",
      schedule: patch.schedule,
    }) as User);
    const schedule = {
      mode: "rotation" as const,
      weekStartsOn: 0,
      rotation: [{ type: "workout" as const, listId: "l1" }],
      rotationStartedAt: "2026-01-05",
    };
    const { result } = renderHook(() => useScheduleDrafts({ schedule, weekStartsOn: 0, onUpdateProfile, t }));
    expect(result.current.startWeekday).toBe(1);
    expect(result.current.rotationDirty).toBe(false);
    await act(async () => {
      await result.current.changeEntry(0, REST_DAY_VALUE);
    });
    expect(result.current.rotationDraft).toEqual([{ type: "rest" }]);
    expect(onUpdateProfile).toHaveBeenCalled();

    await act(async () => {
      await result.current.addDay();
    });
    expect(result.current.rotationDraft).toEqual([{ type: "rest" }, { type: "rest" }]);
    await act(async () => {
      await result.current.removeDay(2);
    });
    expect(result.current.rotationDraft).toHaveLength(2);
    await act(async () => {
      expect(await result.current.pickStartWeekday(1)).toBe(true);
      await result.current.pickStartWeekday(3);
    });
    expect(result.current.startWeekday).toBe(3);
    await act(async () => {
      await result.current.saveRotation();
    });
    expect(onUpdateProfile.mock.calls.length).toBeGreaterThan(2);
    act(() => result.current.resetRotation());
    expect(result.current.rotationDraft).toEqual([{ type: "workout", listId: "l1" }]);
    expect(result.current.startWeekday).toBe(1);

    await act(async () => {
      await result.current.changeEntry(0, "l2");
    });
    expect(result.current.rotationDraft).toEqual([{ type: "workout", listId: "l2" }]);
    await act(async () => {
      expect(await result.current.removeDay(0)).toBe(false);
    });
    expect(result.current.error).toBe("schedule.rotationEmpty");
  });
  });
});
