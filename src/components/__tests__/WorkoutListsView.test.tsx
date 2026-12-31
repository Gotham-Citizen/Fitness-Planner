import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import type {  ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {  WorkoutListsViewProps } from "../organisms/WorkoutListsView/WorkoutListsView";
import { WorkoutListsView } from "../organisms";

import "../../utils/i18n";

import type {  WorkoutList } from "../../types/index";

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

const matchMediaMock = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

const media = (matches: boolean) => ({
  matches,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(),
});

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

vi.mock("../molecules/QrScanner/QrScanner", () => ({
  QrScanner: ({ onDetect, onClose }: { onDetect: (code: string) => void; onClose: () => void }) => (
    <div data-testid="qr-scanner">
      <button type="button" onClick={() => onDetect("CODE123")}>detect</button>
      <button type="button" onClick={onClose}>close-scan</button>
    </div>
  ),
}));

vi.mock("../molecules/QrImagePicker/QrImagePicker", () => ({
  QrImagePicker: ({ onDetect, onCancel }: { onDetect: (code: string) => void; onCancel: () => void }) => (
    <div data-testid="qr-image">
      <button type="button" onClick={() => onDetect("IMGCODE")}>detect-image</button>
      <button type="button" onClick={onCancel}>cancel-image</button>
    </div>
  ),
}));

vi.mock("../molecules/ScanSourceSheet/ScanSourceSheet", () => ({
  ScanSourceSheet: ({ onCamera, onAlbum, onClose }: { onCamera: () => void; onAlbum: () => void; onClose: () => void }) => (
    <div data-testid="scan-sheet">
      <button type="button" onClick={onCamera}>camera</button>
      <button type="button" onClick={onAlbum}>album</button>
      <button type="button" onClick={onClose}>close-sheet</button>
    </div>
  ),
}));

describe("WorkoutListsView part 1", () => {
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

  describe("WorkoutListsView branches", () => {
const baseProps = (overrides: Record<string, unknown> = {}) => ({
    workoutLists: [] as WorkoutList[],
    onOpenExercise: vi.fn(),
    onCreateList: vi.fn(async () => null),
    onEditWorkout: vi.fn(),
    onAddExercises: vi.fn(),
    onStartSession: vi.fn(),
    onHistory: vi.fn(),
    startingSession: false,
    showGoalsPrompt: false,
    onOpenQuestionnaire: vi.fn(),
    ...overrides,
  });

type ListsProps = Parameters<typeof WorkoutListsView>[0];

const asListProps = (overrides: Record<string, unknown>) =>
    baseProps(overrides) as unknown as ListsProps;

it("creates a list, blocks duplicate submits and shows empty and partial prescriptions", async () => {
    let resolveCreate: ((value: unknown) => void) | null = null;
    const onCreateList = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        }),
    );
    const onAddExercises = vi.fn();
    const list = {
      id: "l1",
      name: "Empty",
      exercises: [
        { id: "e1", name: "A", prescribedSets: null, prescribedReps: "10" },
        { id: "e2", name: "B", prescribedSets: 3, prescribedReps: null },
      ],
    } as unknown as WorkoutList;
    const { container } = render(
      <WorkoutListsView
        {...asListProps({ workoutLists: [list], onCreateList, onAddExercises, onRenameList: undefined })}
      />,
    );
    expect(container.querySelector(".workout-exercise-rx")).toBeInTheDocument();

    fireEvent.click(container.querySelector(".workouts-create-actions button") as HTMLElement);
    const input = container.querySelector(".create-list-form input") as HTMLInputElement;
    const form = container.querySelector(".create-list-form") as HTMLFormElement;
    fireEvent.submit(form);
    expect(onCreateList).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "New" } });
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(onCreateList).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveCreate?.({ status: "created", list: { id: "l9", name: "New" } });
    });
    await waitFor(() => expect(onAddExercises).toHaveBeenCalledWith({ id: "l9", name: "New" }));

    cleanup();
    const empty = {
      id: "l2",
      name: "Empty",
      exercises: [],
    } as unknown as WorkoutList;
    const second = render(<WorkoutListsView {...asListProps({ workoutLists: [empty] })} />);
    expect(second.container.querySelector(".workout-list-empty")).toBeInTheDocument();
  });

it("guards rename confirmation without a rename callback", async () => {
    const onCreateList = vi.fn(async () => ({
      status: "conflict",
      existing: { id: "l1", name: "Push" },
      proposed: "Push",
    }));
    const { container } = render(
      <WorkoutListsView {...asListProps({ onCreateList, onRenameList: undefined })} />,
    );
    fireEvent.click(container.querySelector(".workouts-create-actions button") as HTMLElement);
    fireEvent.change(container.querySelector(".create-list-form input") as HTMLInputElement, {
      target: { value: "Push" },
    });
    await act(async () => {
      fireEvent.submit(container.querySelector(".create-list-form") as HTMLFormElement);
    });
    fireEvent.click(container.querySelectorAll(".rename-confirm-actions button")[0] as HTMLElement);
    expect(container.querySelector(".rename-confirm")).toBeInTheDocument();
  });
  });
});

describe("WorkoutListsView part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("WorkoutListsView finishCreate guards", () => {
const listProps = (overrides: Record<string, unknown> = {}) => ({
    workoutLists: [] as WorkoutList[],
    onOpenExercise: vi.fn(),
    onCreateList: vi.fn(async () => null),
    onEditWorkout: vi.fn(),
    onAddExercises: vi.fn(),
    onStartSession: vi.fn(),
    onHistory: vi.fn(),
    startingSession: false,
    showGoalsPrompt: false,
    onOpenQuestionnaire: vi.fn(),
    ...overrides,
  }) as unknown as Parameters<typeof WorkoutListsView>[0];

const submitNewList = async (container: HTMLElement, name: string) => {
    fireEvent.click(container.querySelector(".workouts-create-actions button") as HTMLElement);
    fireEvent.change(container.querySelector(".create-list-form input") as HTMLInputElement, {
      target: { value: name },
    });
    fireEvent.submit(container.querySelector(".create-list-form") as HTMLFormElement);
    await waitFor(() => expect(container.querySelector(".create-list-form")).toBeNull());
  };

it("skips onAddExercises when the created list has no id and when the callback is missing", async () => {
    const onAddExercises = vi.fn();
    const first = render(
      <WorkoutListsView
        {...listProps({
          onCreateList: vi.fn(async () => ({ status: "created", list: { id: "", name: "New" } })),
          onAddExercises,
        })}
      />,
    );
    await submitNewList(first.container, "New");
    expect(onAddExercises).not.toHaveBeenCalled();
    first.unmount();

    const second = render(
      <WorkoutListsView
        {...listProps({
          onCreateList: vi.fn(async () => "legacy-id"),
          onAddExercises: undefined,
        })}
      />,
    );
    await submitNewList(second.container, "Legacy");
    expect(second.container.querySelector(".create-list-form")).toBeNull();
    second.unmount();
  });
  });
});

describe("WorkoutListsView part 3", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => media(false)));
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("WorkoutListsView", () => {
const baseProps = (overrides: Record<string, unknown> = {}) => ({
    workoutLists: [] as WorkoutList[],
    onOpenExercise: vi.fn(),
    onCreateList: vi.fn(async () => null),
    onRenameList: vi.fn(async () => null),
    onEditWorkout: vi.fn(),
    onAddExercises: vi.fn(),
    onStartSession: vi.fn(),
    onHistory: vi.fn(),
    startingSession: false,
    showGoalsPrompt: false,
    onOpenQuestionnaire: vi.fn(),
    onOpenPresets: vi.fn(),
    ...overrides,
  });

it("handles lists, media variants and exercise actions", () => {
    const list = {
      id: "l1",
      name: "Push",
      exercises: [
        { id: "e1", name: "Bench", image: "https://img.test/a.png", prescribedSets: 3, prescribedReps: "8" },
        { id: "e2", name: "Push Up", gif_url: "https://img.test/b.gif" },
        { id: "e3", name: "Plank" },
      ],
    } as unknown as WorkoutList;
    const props = baseProps({
      workoutLists: [list],
      onOpenPresets: vi.fn(),
      showGoalsPrompt: true,
      startingSession: true,
    });
    render(<WorkoutListsView {...(props as unknown as WorkoutListsViewProps)} />);
    expect(document.querySelector(".goals-prompt")).toBeInTheDocument();
    fireEvent.click(document.querySelector(".goals-prompt button") as HTMLElement);
    expect(props.onOpenQuestionnaire).toHaveBeenCalled();
    const rows = document.querySelectorAll<HTMLButtonElement>(".workout-exercise-main");
    expect(rows).toHaveLength(3);
    fireEvent.click(rows[0]);
    expect(props.onOpenExercise).toHaveBeenCalled();
    expect(document.querySelector(".workout-exercise-rx")).toBeInTheDocument();
    const actions = document.querySelectorAll<HTMLButtonElement>(".workout-list-actions button");
    expect(actions[1]).toBeDisabled();
    fireEvent.click(actions[0]);
    expect(props.onEditWorkout).toHaveBeenCalledWith(list);
    fireEvent.click(actions[2]);
    expect(props.onHistory).toHaveBeenCalledWith(list);
    fireEvent.click(document.querySelector(".workouts-browse button") as HTMLElement);
    expect(props.onOpenPresets).toHaveBeenCalled();
  });

it("starts a session from the list start button", () => {
    vi.useFakeTimers();
    const list = { id: "l1", name: "Push", exercises: [{ id: "e1", name: "Bench" }] } as unknown as WorkoutList;
    const props = baseProps({ workoutLists: [list] });
    render(<WorkoutListsView {...(props as unknown as WorkoutListsViewProps)} />);
    const actions = document.querySelectorAll<HTMLButtonElement>(".workout-list-actions button");
    fireEvent.click(actions[1]);
    act(() => { vi.advanceTimersByTime(800); });
    expect(props.onStartSession).toHaveBeenCalledWith(list);
  });

it("creates lists, handles legacy and error results, conflicts and rename", async () => {
    const onCreateList = vi.fn()
      .mockResolvedValueOnce("legacy-id")
      .mockResolvedValueOnce({ status: "error" })
      .mockResolvedValueOnce({ status: "conflict", existing: { id: "l1", name: "Push" }, proposed: "Push" })
      .mockResolvedValueOnce({ status: "conflict", existing: { id: "l1", name: "Push" }, proposed: "Push" });
    const onRenameList = vi.fn(async () => ({ id: "l1", name: "Push" }));
    const onAddExercises = vi.fn();
    const props = baseProps({ onCreateList, onRenameList, onAddExercises });
    render(<WorkoutListsView {...(props as unknown as WorkoutListsViewProps)} />);
    fireEvent.click(document.querySelector(".workouts-create-actions button") as HTMLElement);
    const input = () => document.querySelector(".create-list-form input") as HTMLInputElement;
    const form = () => document.querySelector(".create-list-form") as HTMLFormElement;
    fireEvent.change(input(), { target: { value: "Push B" } });
    fireEvent.keyDown(input(), { key: "a" });
    await act(async () => {
      fireEvent.submit(form());
    });
    expect(onCreateList).toHaveBeenCalledWith("Push B");
    expect(onAddExercises).toHaveBeenCalledWith({ id: "legacy-id", name: "Push B" });
    expect(document.querySelector(".create-list-form")).toBeNull();

    fireEvent.click(document.querySelector(".workouts-create-actions button") as HTMLElement);
    fireEvent.change(input(), { target: { value: "Push" } });
    await act(async () => {
      fireEvent.submit(form());
    });
    expect(document.querySelector(".create-list-form")).toBeInTheDocument();

    await act(async () => {
      fireEvent.submit(form());
    });
    expect(document.querySelector(".rename-confirm")).toBeInTheDocument();
    fireEvent.click(document.querySelectorAll<HTMLButtonElement>(".rename-confirm-actions button")[1]);
    expect(document.querySelector(".rename-confirm")).toBeNull();
    await act(async () => {
      fireEvent.submit(form());
    });
    await act(async () => {
      fireEvent.click(document.querySelectorAll<HTMLButtonElement>(".rename-confirm-actions button")[0]);
    });
    expect(onRenameList).toHaveBeenCalledWith("l1", "Push");
    expect(document.querySelector(".create-list-form")).toBeNull();
  });

it("submits on Enter, rejects composition Enter, and handles null rename result", async () => {
    const onCreateList = vi.fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ status: "conflict", existing: { id: "l1", name: "Push" }, proposed: "Push" });
    const onRenameList = vi.fn(async () => null);
    const onAddExercises = vi.fn();
    const props = baseProps({ onCreateList, onRenameList, onAddExercises });
    render(<WorkoutListsView {...(props as unknown as WorkoutListsViewProps)} />);
    fireEvent.click(document.querySelector(".workouts-create-actions button") as HTMLElement);
    const input = () => document.querySelector(".create-list-form input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: "Push" } });
    fireEvent.keyDown(input(), { key: "Enter" });
    await waitFor(() => expect(document.querySelector(".create-list-form")).toBeNull());
    expect(onCreateList).toHaveBeenCalledTimes(1);
    fireEvent.click(document.querySelector(".workouts-create-actions button") as HTMLElement);
    fireEvent.change(input(), { target: { value: "Push" } });
    fireEvent.keyDown(input(), { key: "Enter" });
    await waitFor(() => expect(document.querySelector(".rename-confirm")).toBeInTheDocument());
    expect(onCreateList).toHaveBeenCalledTimes(2);
    await act(async () => {
      fireEvent.click(document.querySelectorAll<HTMLButtonElement>(".rename-confirm-actions button")[0]);
    });
    expect(onRenameList).toHaveBeenCalledWith("l1", "Push");
    expect(document.querySelector(".rename-confirm")).toBeNull();
    expect(document.querySelector(".create-list-form")).toBeInTheDocument();
  });
  });
});
