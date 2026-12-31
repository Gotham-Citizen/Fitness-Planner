import { cleanup,fireEvent, render } from "@testing-library/react";
import type {  ReactNode } from "react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { HomePage } from "../HomePage/HomePage";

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

describe("HomePage (part 1)", () => {
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const workoutList = { id: "l1", name: "Push Day", exercises: [{ id: "1", name: "Bench Press" }] };

describe("HomePage", () => {
const baseProps = () => ({
    banner: null,
    searchQuery: "",
    searching: false,
    onSearchChange: vi.fn(),
    onClearSearch: vi.fn(),
    schedule: { mode: "fixed" as const, fixed: { [String(new Date().getDay())]: "l1" } },
    workoutLists: [workoutList as never],
    startingSession: false,
    onStartSession: vi.fn(),
    inactiveReaction: null,
    onStartFirstWorkout: vi.fn(),
  });

it("shows today's planned workout and starts it", () => {
    const props = baseProps();
    render(<HomePage {...props} />);
    expect(document.querySelector(".home-today-name")).toHaveTextContent("Push Day");
    fireEvent.click(document.querySelector(".home-today-start") as HTMLElement);
    expect(props.onStartSession).toHaveBeenCalledWith(expect.objectContaining({ id: "l1" }));
  });

it("shows a rest day when today has no workout", () => {
    render(<HomePage {...baseProps()} schedule={{ mode: "fixed", fixed: {} }} />);
    expect(document.querySelector(".home-today")).toBeInTheDocument();
    expect(document.querySelector(".home-today-start")).toBeNull();
  });

it("hides the today card when an inactivity reaction is shown", () => {
    render(<HomePage {...baseProps()} inactiveReaction={{ captionKey: "meme.captions.hello", media: "/m.png" } as never} />);
    expect(document.querySelector(".home-today")).toBeNull();
  });

it("handles search input and clear", () => {
    const props = baseProps();
    const { rerender } = render(<HomePage {...props} />);
    const input = document.querySelector(".planner-search-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "squat" } });
    expect(props.onSearchChange).toHaveBeenCalledWith("squat");
    rerender(<HomePage {...props} searchQuery="squat" searching />);
    fireEvent.click(document.querySelector(".planner-search button") as HTMLElement);
    expect(props.onClearSearch).toHaveBeenCalled();
  });
  });
});

describe("HomePage (part 2)", () => {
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

describe("HomePage branches", () => {
const props = (overrides: Record<string, unknown> = {}) => ({
    banner: null,
    searchQuery: "",
    searching: false,
    onSearchChange: vi.fn(),
    onClearSearch: vi.fn(),
    schedule: { mode: "fixed", weekStartsOn: 0, fixed: { [String(new Date().getDay())]: "l1" } },
    workoutLists: [],
    startingSession: false,
    onStartSession: vi.fn(),
    inactiveReaction: null,
    onStartFirstWorkout: vi.fn(),
    ...overrides,
  });

const asHomeProps = (overrides: Record<string, unknown>) =>
    props(overrides) as unknown as Parameters<typeof HomePage>[0];

it("falls back to a rest day for missing lists and shows the starting label", () => {
    const first = render(<HomePage {...asHomeProps({ workoutLists: undefined })} />);
    expect(first.container.querySelector(".home-today-name")).toHaveTextContent(/Rest/i);
    first.unmount();

    const second = render(
      <HomePage
        {...asHomeProps({
          workoutLists: [{ id: "l1", name: "Push" }],
          startingSession: true,
        })}
      />,
    );
    expect(second.container.querySelector(".home-today-meta")).toBeInTheDocument();
    const start = second.container.querySelector(".home-today-start") as HTMLButtonElement;
    expect(start).toHaveTextContent(/Starting/i);
    expect(start).toBeDisabled();
  });
  });
});
