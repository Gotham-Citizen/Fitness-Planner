import { cleanup } from "@testing-library/react";
import type {  ReactNode } from "react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { difficultiesFor, filterPool, loadTargetFilter, saveTargetFilter, scopedPoolFor, searchScoped, sortPool, targetsFor } from "../PlannerPage/plannerFilters";

import "../../utils/i18n";

import type {  Exercise } from "../../types/index";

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

vi.mock("../../components/atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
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

vi.mock("../useAppRouting", () => ({ useAppRouting: (...args: unknown[]) => mocks.useAppRouting(...args) }));

vi.mock("../useGuardedNavigation", () => ({
  useGuardedNavigation: (...args: unknown[]) => mocks.useGuardedNavigation(...args),
}));

vi.mock("../useSessionFlow", () => ({ useSessionFlow: (...args: unknown[]) => mocks.useSessionFlow(...args) }));

vi.mock("../useSocialFlow", () => ({ useSocialFlow: (...args: unknown[]) => mocks.useSocialFlow(...args) }));

vi.mock("../../components/organisms/PkMatchView/PkMatchView", () => ({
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

vi.mock("../../components/organisms/EditWorkoutView/EditWorkoutView", () => ({
  EditWorkoutView: ({ effortScale }: { effortScale: string }) => (
    <div data-testid="edit-workout" data-effort={effortScale} />
  ),
}));

vi.mock("../../components/molecules/LeavePrompt/LeavePrompt", () => ({
  LeavePrompt: (props: { postFinish?: boolean; addFlow?: boolean }) => (
    <div data-testid="leave-prompt" data-post={String(props.postFinish)} data-add={String(props.addFlow)} />
  ),
}));

describe("plannerFilters (part 1)", () => {
const exercises = [
  { id: "1", name: "Bench Press", target: "chest", category: "chest", equipment: "barbell", difficulty: 2 },
  { id: "2", name: "Push Up", target: "chest", category: "chest", equipment: "bodyweight", difficulty: 1 },
  { id: "3", name: "Squat", target: "quads", category: "legs", equipment: "barbell", difficulty: 2 },
  { id: "4", name: "Custom Move", target: "back", category: "back", equipment: "custom", isCustom: true, difficulty: 3 },
] as unknown as Exercise[];

afterEach(() => {
  sessionStorage.clear();
});

describe("plannerFilters", () => {
  it("saves and loads the target filter safely", () => {
    expect(loadTargetFilter()).toBeNull();
    saveTargetFilter({ scope: "chest", target: "upper-chest" } as never);
    expect(loadTargetFilter()).toEqual({ scope: "chest", target: "upper-chest" });
    sessionStorage.setItem("planner-target-filter", "not json");
    expect(loadTargetFilter()).toBeNull();
    sessionStorage.setItem("planner-target-filter", JSON.stringify({ scope: 1 }));
    expect(loadTargetFilter()).toBeNull();
  });

  it("builds the scoped pool by target, category, equipment or all", () => {
    expect(scopedPoolFor(null, {})).toEqual([]);
    expect(scopedPoolFor(exercises, { targetName: "chest" })).toHaveLength(2);
    expect(scopedPoolFor(exercises, { categoryName: "legs" })).toHaveLength(1);
    expect(scopedPoolFor(exercises, { equipment: "custom" })).toHaveLength(1);
    expect(scopedPoolFor(exercises, { equipment: "barbell" })).toHaveLength(2);
    expect(scopedPoolFor(exercises, {})).toHaveLength(4);
  });

  it("lists difficulties, targets and filters the pool", () => {
    expect(difficultiesFor(null)).toEqual([]);
    expect(difficultiesFor(exercises)).toEqual([1, 2, 3]);
    const targets = targetsFor(exercises, "en");
    expect(targets.map((t) => t.name)).toContain("chest");
    expect(targetsFor(null, "en")).toEqual([]);
    expect(filterPool(exercises, "chest", null)).toHaveLength(2);
    expect(filterPool(exercises, "chest", 2)).toHaveLength(1);
    expect(filterPool(exercises, null, 1)).toHaveLength(1);
  });

  it("sorts by name or difficulty", () => {
    expect(sortPool(null, true, false, "en")).toEqual([]);
    expect(sortPool(exercises, false, false, "en")).toBe(exercises);
    expect(sortPool(exercises, true, false, "en").map((e) => e.id)).toEqual(["1", "4", "2", "3"]);
    expect(sortPool(exercises, false, true, "en").map((e) => e.id)).toEqual(["2", "1", "3", "4"]);
  });

  it("searches inside the scope with optional difficulty and sorting", () => {
    expect(searchScoped(exercises, "   ", "en", false, false, null)).toEqual([]);
    expect(searchScoped(exercises, "chest", "en", false, false, null)).toHaveLength(2);
    expect(searchScoped(exercises, "chest", "en", false, false, 2)).toHaveLength(1);
    expect(searchScoped(exercises, "chest", "en", true, false, null).map((e) => e.id)).toEqual(["1", "2"]);
    expect(searchScoped(exercises, "chest", "en", false, true, null).map((e) => e.id)).toEqual(["2", "1"]);
  });
});

describe("plannerFilters edge cases", () => {
  it("ignores storage errors", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => saveTargetFilter({ scope: "a", target: "b" } as never)).not.toThrow();
    spy.mockRestore();
  });
});
});

describe("plannerFilters (part 2)", () => {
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

describe("plannerFilters default difficulty", () => {
const ex = (id: string, name: string, difficulty?: number): Exercise =>
    ({ id, name, target: "chest", category: "chest", equipment: "barbell", difficulty } as Exercise);

it("treats a missing difficulty as level 1 in every helper", () => {
    const missingA = ex("1", "Bench Press");
    const explicit = ex("2", "Bench Row", 1);
    const missingB = ex("3", "Bench Dip");
    expect(difficultiesFor([missingA, explicit, missingB])).toEqual([1]);
    expect(filterPool([missingA, explicit], null, 1)).toHaveLength(2);
    expect(sortPool([missingA, explicit, missingB], false, true, "en")).toHaveLength(3);
    expect(searchScoped([missingA, explicit], "bench", "en", false, false, 1)).toHaveLength(2);
    expect(searchScoped([missingA, missingB], "bench", "en", false, true, null)).toHaveLength(2);
  });
  });
});
