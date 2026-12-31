import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ScheduleConfigureStep } from "../organisms/PlanScheduleView/ScheduleConfigureStep";

import { REST_DAY_VALUE } from "../../lib/schedule";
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

describe("ScheduleConfigureStep branches", () => {
it("renders the rotation loop with workout entry, note, error and open sheet", () => {
    const drafts = {
      saving: null,
      error: "save failed",
      fixedDraft: {},
      rotationDraft: [
        { type: "workout", listId: "l1" },
        { type: "rest" },
      ],
      changeEntry: vi.fn(),
      addDay: vi.fn(),
      removeDay: vi.fn(),
      startWeekday: 0,
      pickStartWeekday: vi.fn(),
      setFixedDraft: vi.fn(),
    };
    const choices = {
      fixedOptions: () => [],
      rotationOptions: () => [
        { value: REST_DAY_VALUE, label: "Rest", icon: "rest" },
        { value: "l1", label: "Push", icon: "routine" },
      ],
      loopDayNote: () => "today",
      weekStartDayNote: () => null,
    };
    const { container } = render(
      <ScheduleConfigureStep
        mode="rotation"
        locale="en"
        drafts={drafts as never}
        weekStartsOnDraft={0}
        choices={choices as never}
        onPickWeekStart={vi.fn()}
        onPickFixedDay={vi.fn()}
        onGoBack={vi.fn()}
        onGoNext={vi.fn()}
        dayPickerOpen
        onOpenDayPicker={vi.fn()}
        onCloseDayPicker={vi.fn()}
      />,
    );
    expect(container.querySelector(".plan-schedule-day-note")).toHaveTextContent("today");
    expect(container.querySelector(".account-inline-error")).toHaveTextContent("save failed");
    expect(document.querySelector(".wheel-sheet")).toBeInTheDocument();
    expect(container.querySelectorAll(".plan-schedule-loop-row")).toHaveLength(2);
  });

it("renders the fixed schedule with a week-start note", () => {
    const drafts = {
      saving: null,
      error: null,
      fixedDraft: {},
      rotationDraft: [],
      changeEntry: vi.fn(),
      addDay: vi.fn(),
      removeDay: vi.fn(),
      startWeekday: 0,
      pickStartWeekday: vi.fn(),
      setFixedDraft: vi.fn(),
    };
    const choices = {
      fixedOptions: () => [{ value: "", label: "Rest", icon: "rest" }],
      rotationOptions: () => [],
      loopDayNote: () => null,
      weekStartDayNote: () => "note text",
    };
    const { container } = render(
      <ScheduleConfigureStep
        mode="fixed"
        locale="en"
        drafts={drafts as never}
        weekStartsOnDraft={1}
        choices={choices as never}
        onPickWeekStart={vi.fn()}
        onPickFixedDay={vi.fn()}
        onGoBack={vi.fn()}
        onGoNext={vi.fn()}
        dayPickerOpen={false}
        onOpenDayPicker={vi.fn()}
        onCloseDayPicker={vi.fn()}
      />,
    );
    expect(container.querySelector(".plan-schedule-day-note")).toHaveTextContent("note text");
  });
  });
