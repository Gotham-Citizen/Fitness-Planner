import { cleanup, fireEvent, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuestionnaireView } from "../organisms/QuestionnaireView/QuestionnaireView";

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

describe("QuestionnaireView branches", () => {
it("ignores unrelated keys and shows the saving label on the last step", () => {
    const initialAnswers = {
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
    };
    const { container } = render(
      <QuestionnaireView initialAnswers={initialAnswers as never} saving onSave={vi.fn()} onBack={vi.fn()} />,
    );
    fireEvent.keyDown(window, { key: "a" });
    fireEvent.keyDown(window, { key: "Esc" });
    for (let i = 1; i < 8; i += 1) {
      fireEvent.click(container.querySelector(".auth-step-next") as HTMLElement);
    }
    expect(container.querySelector(".auth-submit")).toHaveTextContent(/Saving/i);
  });

it("shows the save label and ignores Escape on step one without onBack", () => {
    const initialAnswers = {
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
    };
    const { container } = render(
      <QuestionnaireView initialAnswers={initialAnswers as never} onSave={vi.fn()} />,
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(container.querySelector(".questionnaire")).toBeInTheDocument();
    for (let i = 1; i < 8; i += 1) {
      fireEvent.click(container.querySelector(".auth-step-next") as HTMLElement);
    }
    expect(container.querySelector(".auth-submit")).toHaveTextContent(/Save/i);
    expect(container.querySelector(".auth-submit")).not.toHaveTextContent(/Saving/i);
  });
  });
