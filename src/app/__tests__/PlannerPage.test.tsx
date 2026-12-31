import { cleanup,fireEvent, render } from "@testing-library/react";
import type {  ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PlannerPage, type PlannerPageProps } from "../PlannerPage/PlannerPage";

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

describe("PlannerPage (part 1)", () => {
const exercises = [
  { id: "1", name: "Bench Press", target: "chest", category: "chest", equipment: "barbell", difficulty: 2 },
  { id: "2", name: "Push Up", target: "chest", category: "chest", equipment: "bodyweight", difficulty: 1 },
  { id: "3", name: "Squat", target: "quads", category: "legs", equipment: "barbell", difficulty: 2 },
] as unknown as Exercise[];

const media = (matches = false) => ({
  matches,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => media()));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PlannerPage", () => {
const plannerProps = (overrides: Partial<PlannerPageProps> = {}): PlannerPageProps => ({
    banner: null,
    activeTab: "exercises",
    onTabChange: vi.fn(),
    exercises,
    workoutLists: [],
    searchQuery: "",
    recentRows: { touched: [], unexplored: [] },
    onSelectExercise: vi.fn(),
    onSaveExercise: vi.fn(),
    onClearSearch: vi.fn(),
    onQueryChange: vi.fn(),
    onRequestRecent: vi.fn(),
    sortAlpha: false,
    sortByDifficulty: false,
    onToggleSortAlpha: vi.fn(),
    onAutoFocusSearchHandled: vi.fn(),
    onSelectCategory: vi.fn(),
    ...overrides,
  });

it("opens the library drawer, filters, sorts and autofocuses the search", () => {
    const props = plannerProps({ autoFocusSearch: true, onAutoFocusSearchHandled: vi.fn(), onSelectCategory: vi.fn() });
    render(<PlannerPage {...props} />);
    expect(document.querySelector(".movement-list")).toBeInTheDocument();
    expect(document.activeElement).toBe(document.querySelector(".planner-search-input"));
    expect(props.onAutoFocusSearchHandled).toHaveBeenCalled();
    expect(props.onRequestRecent).toHaveBeenCalled();

    fireEvent.click(document.querySelector(".panel-fab") as HTMLElement);
    expect(document.querySelector(".exercise-panel")).toHaveClass("is-drawer-open");
    const tabs = document.querySelectorAll<HTMLButtonElement>(".panel-tab");
    expect(tabs.length).toBe(3);
    fireEvent.click(tabs[1]);
    expect(tabs[1]).toHaveAttribute("aria-pressed", "true");
    expect(document.querySelector(".panel-subtitle")).toHaveTextContent(/equipment/i);
    fireEvent.click(tabs[2]);
    expect(document.querySelector(".panel-subtitle")).toHaveTextContent(/recent/i);
    fireEvent.click(document.querySelector(".panel-tab.is-selected") as HTMLElement);
    fireEvent.click(document.querySelector(".panel-drawer-close") as HTMLElement);
    expect(document.querySelector(".exercise-panel")).not.toHaveClass("is-drawer-open");

    fireEvent.click(document.querySelector(".sort-alpha-toggle") as HTMLElement);
    expect(props.onToggleSortAlpha).toHaveBeenCalled();

    fireEvent.click(document.querySelector(".sort-difficulty-toggle") as HTMLElement);
    expect(document.querySelector(".effpick")).toBeInTheDocument();
    const options = document.querySelectorAll<HTMLElement>(".effpick .menu-item");
    expect(options.length).toBeGreaterThan(0);
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(options[0]);
    expect(document.querySelector(".sort-difficulty-toggle")).toHaveClass("is-active");
  });

  it("closes the difficulty picker sheet without picking a level", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ ...media(), matches: true })));
    render(<PlannerPage {...plannerProps({ sortByDifficulty: false })} />);
    fireEvent.click(document.querySelector(".sort-difficulty-toggle") as HTMLElement);
    expect(document.querySelector(".effpick")).toBeInTheDocument();
    fireEvent.click(document.querySelector(".sheet-overlay-bg") as HTMLElement);
    expect(document.querySelector(".effpick")).not.toBeInTheDocument();
    expect(document.querySelector(".sort-difficulty-toggle")).not.toHaveClass("is-active");
  });

  it("opens the difficulty picker and passes the picked level to the filter", () => {
    render(<PlannerPage {...plannerProps({ sortByDifficulty: false })} />);
    fireEvent.click(document.querySelector(".sort-difficulty-toggle") as HTMLElement);
    expect(document.querySelector(".effpick")).toBeInTheDocument();
    const options = document.querySelectorAll<HTMLElement>(".effpick .menu-item");
    fireEvent.click(options[0]);
    expect(document.querySelector(".sort-difficulty-toggle")).toHaveClass("is-active");
  });

it("clears the active scope and renders the programs tab without a sidebar", () => {
    const props = plannerProps({
      activeTab: "programs",
      selectedTarget: { name: "chest", label: "Chest", categoryLabel: "Chest", count: 0, exercises: [] },
      onSelectCategory: vi.fn(),
      workoutLists: [{ id: "l1", name: "Push" }],
    });
    const { rerender } = render(<PlannerPage {...props} />);
    expect(document.querySelector(".panel-fab")).toBeNull();
    expect(document.querySelector(".programs-view")).toBeInTheDocument();

    const nextProps = plannerProps({
      selectedTarget: { name: "chest", label: "Chest", categoryLabel: "Chest", count: 0, exercises: [] },
      onSelectCategory: vi.fn(),
    });
    rerender(<PlannerPage {...nextProps} />);
    fireEvent.click(document.querySelector(".clear-scope-toggle") as HTMLElement);
    expect(document.querySelector(".movement-list")).toBeInTheDocument();
  });

it("handles the scope clear button without a callback", () => {
    const props = plannerProps({
      selectedTarget: { name: "chest", label: "Chest", categoryLabel: "Chest", count: 0, exercises: [] },
    });
    render(<PlannerPage {...props} />);
    fireEvent.click(document.querySelector(".clear-scope-toggle") as HTMLElement);
    expect(document.querySelector(".clear-scope-toggle")).toBeInTheDocument();
  });
  });
});

describe("PlannerPage (part 2)", () => {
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

describe("PlannerPage branches", () => {
const exercises = [
    { id: "e1", name: "Bench Press", category: "chest", target: "chest", equipment: "barbell" },
  ] as never;

const props = (overrides: Record<string, unknown> = {}) => ({
    banner: null,
    activeTab: "exercises",
    onTabChange: vi.fn(),
    exercises,
    workoutLists: [],
    searchQuery: "",
    recentRows: { touched: [], unexplored: [] },
    onSelectExercise: vi.fn(),
    onSaveExercise: vi.fn(),
    onClearSearch: vi.fn(),
    onQueryChange: vi.fn(),
    onRequestRecent: vi.fn(),
    sortAlpha: false,
    sortByDifficulty: false,
    onToggleSortAlpha: vi.fn(),
    onAutoFocusSearchHandled: vi.fn(),
    onSelectCategory: vi.fn(),
    ...overrides,
  });

type PageProps = Parameters<typeof PlannerPage>[0];

const asPageProps = (overrides: Record<string, unknown>) => props(overrides) as unknown as PageProps;

it("handles PK pick ids, autofocus guards and both sorts", () => {
    const first = render(<PlannerPage {...asPageProps({ pkPick: true, pkPickAddedIds: [] })} />);
    expect(first.container.querySelector(".planner-search-input")).toBeInTheDocument();
    first.unmount();

    const pkAdded = render(<PlannerPage {...asPageProps({ pkPick: true, pkPickAddedIds: ["e1"] })} />);
    expect(pkAdded.container.querySelector(".planner-search-input")).toBeInTheDocument();
    pkAdded.unmount();

    const pending = render(
      <PlannerPage {...asPageProps({ pendingAddList: { id: "l1", name: "Push" }, sortByDifficulty: true })} />,
    );
    expect(pending.container.querySelector(".planner-search-input")).toBeInTheDocument();
    pending.unmount();

    const alpha = render(<PlannerPage {...asPageProps({ sortAlpha: true })} />);
    expect(alpha.container.querySelector(".planner-search-input")).toBeInTheDocument();
    alpha.unmount();

    const noExercises = render(<PlannerPage {...asPageProps({ exercises: null, autoFocusSearch: true })} />);
    expect(noExercises.container.firstChild).not.toBeNull();
    noExercises.unmount();

    const original = document.querySelector.bind(document);
    vi.spyOn(document, "querySelector").mockImplementation((selector) => {
      if (selector === ".planner-search-input") return null;
      return original(selector);
    });
    const missingProps = asPageProps({ autoFocusSearch: true });
    const missingEl = render(<PlannerPage {...missingProps} />);
    expect(missingProps.onAutoFocusSearchHandled).not.toHaveBeenCalled();
    missingEl.unmount();
    vi.restoreAllMocks();

    const fakeInput = {
      focus: vi.fn(),
      value: undefined,
      setSelectionRange: vi.fn(() => {
        throw new Error("unsupported");
      }),
    };
    vi.spyOn(document, "querySelector").mockImplementation((selector) => {
      if (selector === ".planner-search-input") return fakeInput as never;
      return original(selector);
    });
    const fakeProps = asPageProps({ autoFocusSearch: true });
    render(<PlannerPage {...fakeProps} />);
    expect(fakeProps.onAutoFocusSearchHandled).toHaveBeenCalled();
  });
  });
});
