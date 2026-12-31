import { act, cleanup,renderHook } from "@testing-library/react";
import type {  ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useQuestionnaireWizard } from "../organisms/QuestionnaireView/useQuestionnaireWizard";

import "../../utils/i18n";

const mediaQuery = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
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



describe("useQuestionnaireWizard part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery));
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
it("checks stepAnswersComplete at the final wizard step", () => {
    const { result } = renderHook(() => useQuestionnaireWizard({}));
    act(() => result.current.setStep(7));
    act(() => result.current.setAnswers((prev) => ({ ...prev, bodyweight: "70" })));
    expect(result.current.stepAnswersComplete()).toBe(true);
    act(() => result.current.setStep(8));
    expect(result.current.stepAnswersComplete()).toBe(false);
  });
  });
});

describe("useQuestionnaireWizard part 2", () => {
  describe("useQuestionnaireWizard branch edges", () => {
  it("checks bodyweight on step 7 and stops Next on the last step", () => {
    const { result } = renderHook(() => useQuestionnaireWizard({}));
    act(() => {
      result.current.setStep(7);
      result.current.setAnswers((prev) => ({ ...prev, bodyweight: "0" }));
    });
    expect(result.current.stepAnswersComplete()).toBe(false);
    act(() => result.current.setStep(8));
    expect(result.current.stepAnswersComplete()).toBe(false);
    act(() => result.current.handleNext());
    expect(result.current.step).toBe(8);
  });
});
});

describe("useQuestionnaireWizard part 3", () => {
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

  describe("useQuestionnaireWizard branches", () => {
it("parses fallbacks, toggles focus and blocks incomplete saves", async () => {
    const onSave = vi.fn(async () => undefined);
    const { result } = renderHook(() =>
      useQuestionnaireWizard({
        initialAnswers: { goal: null, daysPerWeek: "abc" } as never,
        onSave,
      }),
    );
    expect(result.current.answers.daysPerWeek).toBeNull();

    act(() => result.current.setAnswers((prev) => ({ ...prev, focus: undefined } as never)));
    act(() => result.current.toggleFocus("chest"));
    expect(result.current.answers.focus).toEqual(["chest"]);
    act(() => result.current.toggleFocus("chest"));
    expect(result.current.answers.focus).toEqual(["full-body"]);
    act(() => result.current.toggleFocus("full-body"));
    expect(result.current.answers.focus).toEqual(["full-body"]);

    act(() => {
      result.current.setStep(2);
      result.current.setAnswers((prev) => ({ ...prev, focus: undefined } as never));
    });
    expect(result.current.stepAnswersComplete()).toBe(false);

    const base = {
      goal: "muscle",
      experience: "beginner",
      focus: ["full-body"],
      scheduleMode: "fixed",
      daysPerWeek: 3,
      workoutDays: 2,
      restDays: 1,
      equipment: "gym",
      sessionMinutes: 45,
      bodyweight: "70",
      bodyweightUnit: "kg",
      generatePlan: false,
    };
    const invalid = [
      { ...base, goal: null },
      { ...base, experience: null },
      { ...base, equipment: null },
      { ...base, daysPerWeek: null },
      { ...base, scheduleMode: "rotation", workoutDays: null },
      { ...base, scheduleMode: "rotation", restDays: null },
      { ...base, bodyweight: "0" },
    ];
    for (const answers of invalid) {
      act(() => result.current.setAnswers(answers as never));
      await act(async () => {
        await result.current.handleSave();
      });
    }
    expect(onSave).not.toHaveBeenCalled();

    act(() => result.current.setAnswers(base as never));
    await act(async () => {
      await result.current.handleSave();
    });
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ goal: "muscle", bodyweight: 70 }));
  });

it("supports rotation schedules from initial answers through step checks and save", async () => {
    const onSave = vi.fn();
    const { result } = renderHook(() => useQuestionnaireWizard({
      initialAnswers: {
        goal: "muscle",
        experience: "beginner",
        focus: ["full-body"],
        scheduleMode: "rotation",
        daysPerWeek: 3,
        workoutDays: 3,
        restDays: 2,
        equipment: "gym",
        sessionMinutes: 45,
        bodyweight: 70,
        bodyweightUnit: "kg",
      } as never,
      onSave,
    }));
    expect(result.current.answers.scheduleMode).toBe("rotation");
    act(() => result.current.setStep(4));
    expect(result.current.stepAnswersComplete()).toBe(true);
    act(() => result.current.setAnswers((prev) => ({ ...prev, workoutDays: null as never })));
    expect(result.current.stepAnswersComplete()).toBe(false);
    act(() => result.current.setAnswers((prev) => ({ ...prev, workoutDays: 3 })));
    await act(async () => { await result.current.handleSave(); });
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      scheduleMode: "rotation",
      daysPerWeek: 3,
    }));
  });
  });
});
