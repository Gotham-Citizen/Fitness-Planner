import { cleanup } from "@testing-library/react";
import type {  ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createBalanceFormatters } from "../organisms/MuscleBalanceView/balanceFormat";

import "../../utils/i18n";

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

describe("balanceFormat (part 1)", () => {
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

describe("balanceFormat branches", () => {
const t = (key: string) => key;

it("handles missing strengths and untrained muscles", () => {
    const f = createBalanceFormatters({
      mode: "strength",
      levels: {},
      volume: {},
      fatigue: {},
      strength: {},
      strengthTrained: { chest: true },
      t,
    });
    expect(f.barPercentFor("chest")).toBe(0);
    expect(f.detailFor("chest")).toBe("0% balance.weak");
    expect(f.detailFor("back")).toBe("balance.notTrained");
  });

it("labels ready, recovering and fatigued states in both modes", () => {
    const fatigue = { a: 0, b: 0.3, c: 0.8 };
    for (const mode of ["fatigue", "recovery"] as const) {
      const f = createBalanceFormatters({
        mode,
        levels: {},
        volume: {},
        fatigue,
        strength: {},
        strengthTrained: {},
        t,
      });
      expect(f.detailFor("a")).toContain("balance.ready");
      expect(f.detailFor("b")).toContain("balance.recovering");
      expect(f.detailFor("c")).toContain("balance.fatigued");
      expect(f.badgeFor("a")).toBe("—");
    }
  });
  });
});

describe("balanceFormat (part 2)", () => {
const mediaQuery = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("muscle balance model and formatters", () => {
it("formats bars, badges and details for each mode", () => {
    const t = vi.fn((key: string, options?: Record<string, unknown>) =>
      options ? `${key}:${Object.values(options).join(",")}` : key,
    );
    const base = {
      levels: { chest: 3, back: 0 },
      volume: { chest: 2.34, back: 0 },
      fatigue: { chest: 0.4, back: 0 },
      strength: { chest: 0.6, back: 0 },
      strengthTrained: { chest: true },
      t,
    };
    const volume = createBalanceFormatters({ ...base, mode: "volume" });
    expect(volume.barPercentFor("chest")).toBe(75);
    expect(volume.barPercentFor("back")).toBe(0);
    expect(volume.badgeFor("chest")).toBe("L3");
    expect(volume.badgeFor("back")).toBe("—");
    expect(volume.detailFor("chest")).toBe("balance.effectiveSets:2.3");

    const ready = createBalanceFormatters({ ...base, mode: "ready" });
    expect(ready.barPercentFor("chest")).toBe(60);
    expect(ready.badgeFor("chest")).toBe("60%");
    expect(ready.detailFor("chest")).toBe("60% balance.ready");

    const strength = createBalanceFormatters({ ...base, mode: "strength" });
    expect(strength.barPercentFor("chest")).toBe(60);
    expect(strength.barPercentFor("back")).toBe(0);
    expect(strength.badgeFor("chest")).toBe("L3 (60%)");
    expect(strength.badgeFor("back")).toBe("—");
    expect(strength.detailFor("chest")).toBe("60% balance.weak");
    expect(strength.detailFor("back")).toBe("balance.notTrained");

    const strong = createBalanceFormatters({
      ...base,
      mode: "strength",
      strength: { chest: 0.95, back: 0.8 },
      strengthTrained: { chest: true, back: true },
    });
    expect(strong.detailFor("chest")).toBe("95% balance.strong");
    expect(strong.detailFor("back")).toBe("80% balance.developing");

    const fatigue = createBalanceFormatters({ ...base, mode: "fatigue" });
    expect(fatigue.barPercentFor("chest")).toBe(75);
    expect(fatigue.badgeFor("chest")).toBe("L3 (40%)");
    expect(fatigue.badgeFor("back")).toBe("—");
    expect(fatigue.detailFor("chest")).toContain("40% ");

    const recovery = createBalanceFormatters({ ...base, mode: "recovery" });
    expect(recovery.detailFor("chest")).toContain("40% ");

    const clamped = createBalanceFormatters({
      ...base,
      mode: "ready",
      fatigue: { chest: 3, back: -1 },
      strength: { chest: 2, back: -1 },
    });
    expect(clamped.barPercentFor("chest")).toBe(0);
    expect(clamped.barPercentFor("back")).toBe(100);
  });
  });
});
