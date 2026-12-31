import { act, cleanup,fireEvent, render, waitFor } from "@testing-library/react";
import type {  ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PlanScheduleView } from "../organisms";

import "../../utils/i18n";

import type { User, WorkoutList } from "../../types/index"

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

describe("PlanScheduleView part 1", () => {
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

  describe("PlanScheduleView", () => {
it("steps through configure and preview and handles Escape", async () => {
    const list = { id: "l1", name: "Push", exercises: [] } as unknown as WorkoutList;
    const user = {
      id: "u1",
      schedule: { mode: "fixed", weekStartsOn: 0, fixed: {} },
    } as unknown as User;
    const onUpdateProfile = vi.fn(async (patch: Record<string, unknown>) => ({
      ...user,
      schedule: patch.schedule,
    }) as User);
    const onBack = vi.fn();
    const { container } = render(
      <PlanScheduleView user={user} workoutLists={[list]} onUpdateProfile={onUpdateProfile} onBack={onBack} />,
    );
    expect(container.querySelector(".plan-schedule")).toBeInTheDocument();
    fireEvent.click(container.querySelector(".plan-schedule-picker") as HTMLElement);
    fireEvent.click(document.querySelector(".wheel-sheet-backdrop") as HTMLElement);
    await act(async () => {
      fireEvent.click(container.querySelectorAll(".plan-schedule-step-actions button")[1] as HTMLElement);
    });
    await waitFor(() => expect(container.querySelector(".plan-schedule-step-actions")).toBeInTheDocument());
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(container.querySelector(".plan-schedule-editor")).toBeInTheDocument());
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onBack).toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Escape", ctrlKey: true });
    fireEvent.keyDown(window, { key: "Enter" });
  });

it("shows loading without a user and supports rotation controls", async () => {
    const user = {
      id: "u1",
      schedule: { mode: "rotation", weekStartsOn: 0, rotation: [{ type: "rest" }], rotationStartedAt: "2026-01-05" },
    } as unknown as User;
    const onUpdateProfile = vi.fn(async (patch: Record<string, unknown>) => ({
      ...user,
      schedule: patch.schedule,
    }) as User);
    const loading = render(<PlanScheduleView user={null} workoutLists={[]} onUpdateProfile={onUpdateProfile} />);
    expect(loading.container.querySelector(".loading")).toBeInTheDocument();
    loading.unmount();
    const { container } = render(
      <PlanScheduleView user={user} workoutLists={[{ id: "l1", name: "Push", exercises: [] } as unknown as WorkoutList]} onUpdateProfile={onUpdateProfile} />,
    );
    fireEvent.click(container.querySelector(".plan-schedule-add-day") as HTMLElement);
    await waitFor(() => expect(container.querySelectorAll(".plan-schedule-loop-row")).toHaveLength(2));
    const rowButtons = container.querySelectorAll(".plan-schedule-loop-row button");
    fireEvent.click(rowButtons[rowButtons.length - 1] as HTMLElement);
    await waitFor(() => expect(container.querySelectorAll(".plan-schedule-loop-row")).toHaveLength(1));
  });
  });

  describe("PlanScheduleView branches", () => {
const makeUser = () => ({
    id: "u1",
    schedule: {
      mode: "fixed",
      weekStartsOn: 0,
      fixed: { [String(new Date().getDay())]: "l1" },
    },
  }) as unknown as User;

it("saves week start and fixed days, guards Escape, and previews today", async () => {
    const list = { id: "l1", name: "Push", exercises: [] } as unknown as WorkoutList;
    let user = makeUser();
    const patches: Array<Record<string, unknown>> = [];
    const onUpdateProfile = vi.fn(async (patch: Record<string, unknown>) => {
      patches.push(patch);
      user = { ...user, schedule: patch.schedule } as User;
      return user;
    });
    const onBack = vi.fn();
    const { container } = render(
      <PlanScheduleView user={user} workoutLists={[list]} onUpdateProfile={onUpdateProfile} onBack={onBack} />,
    );

    // Escape guards: prevented, composing, modifier keys and an open day sheet.
    const prevented = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    prevented.preventDefault();
    window.dispatchEvent(prevented);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", metaKey: true }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", altKey: true }));
    fireEvent.click(container.querySelector(".plan-schedule-picker") as HTMLElement);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(onBack).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector(".wheel-sheet-backdrop") as HTMLElement);

    // Escape with a pending save is ignored too.
    let resolveSave: (u: User) => void = () => {};
    onUpdateProfile.mockImplementationOnce(() => new Promise<User>((resolve) => { resolveSave = resolve; }));
    fireEvent.click(container.querySelector(".plan-schedule-picker") as HTMLElement);
    const monday = [...document.querySelectorAll<HTMLElement>(".wheel-sheet-item")]
      .find((item) => item.textContent?.includes("Monday"));
    fireEvent.click(monday as HTMLElement);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(onBack).not.toHaveBeenCalled();
    await act(async () => {
      resolveSave({ ...user, schedule: { ...user.schedule, weekStartsOn: 1 } } as User);
    });

    // Pick a fixed routine from the day row.
    // makeUser() already assigns Push to today, so pick a different weekday row.
    const otherRow = [...container.querySelectorAll(".plan-schedule-day-row")]
      .find((row) => !row.querySelector(".routine-select-trigger")?.textContent?.includes("Push"));
    const trigger = otherRow?.querySelector(".routine-select-trigger") as HTMLElement;
    fireEvent.click(trigger);
    const option = [...document.querySelectorAll<HTMLElement>(".routine-select-item")]
      .find((item) => item.textContent?.includes("Push"));
    fireEvent.click(option as HTMLElement);
    await waitFor(() => expect(patches.some((p) => (p.schedule as Record<string, unknown>).fixed)).toBe(true));

    // Back on step 1 leaves the page.
    fireEvent.click(container.querySelectorAll(".plan-schedule-step-actions button")[0] as HTMLElement);
    expect(onBack).toHaveBeenCalledTimes(1);

    // Next saves and moves to the preview with today's routine.
    fireEvent.click(container.querySelectorAll(".plan-schedule-step-actions button")[1] as HTMLElement);
    await waitFor(() => expect(container.querySelector(".plan-schedule-step-actions")).toBeInTheDocument());
    expect(container.textContent).toContain("Push");
    fireEvent.click(container.querySelectorAll(".plan-schedule-step-actions button")[0] as HTMLElement);
    await waitFor(() => expect(container.querySelector(".plan-schedule-editor")).toBeInTheDocument());
  });

it("stays on configure when a save fails and previews a missing routine as rest", async () => {
    const user = makeUser();
    const failing = vi.fn(async () => { throw new Error("nope"); });
    const { container, unmount } = render(
      <PlanScheduleView user={user} workoutLists={[]} onUpdateProfile={failing} onBack={vi.fn()} />,
    );
    fireEvent.click(container.querySelectorAll(".plan-schedule-step-actions button")[1] as HTMLElement);
    await waitFor(() => expect(container.querySelector(".account-inline-error")).toHaveTextContent("nope"));
    expect(container.querySelector(".plan-schedule-editor")).toBeInTheDocument();
    unmount();

    // A saved routine that no longer exists previews as a rest day.
    const missing = {
      id: "u1",
      schedule: { mode: "fixed", fixed: { [String(new Date().getDay())]: "gone" } },
    } as unknown as User;
    const onUpdateProfile = vi.fn(async () => ({ ...missing }));
    const onBack = vi.fn();
    const second = render(
      <PlanScheduleView user={missing} workoutLists={[]} onUpdateProfile={onUpdateProfile} onBack={onBack} />,
    );
    fireEvent.click(second.container.querySelectorAll(".plan-schedule-step-actions button")[1] as HTMLElement);
    await waitFor(() => expect(second.container.querySelector(".plan-schedule-step-actions")).toBeInTheDocument());
    expect(second.container.textContent).toContain("Rest");
    fireEvent.click(second.container.querySelectorAll(".plan-schedule-step-actions button")[1] as HTMLElement);
    expect(onBack).toHaveBeenCalled();
  });
  });
});

describe("PlanScheduleView part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("PlanScheduleView branch edges", () => {
  it("stays on configure when the save fails", async () => {
    const user = {
      id: "u1",
      schedule: {
        mode: "fixed",
        weekStartsOn: 0,
        fixed: { [String(new Date().getDay())]: "l1" },
      },
    } as never;
    const onUpdateProfile = vi.fn(async () => null);
    const { container } = render(
      <PlanScheduleView
        user={user}
        workoutLists={[{ id: "l1", name: "Push", exercises: [] } as never]}
        onUpdateProfile={onUpdateProfile as never}
        onBack={vi.fn()}
      />,
    );
    await act(async () => {
      fireEvent.click(container.querySelectorAll(".plan-schedule-step-actions button")[1] as HTMLElement);
    });
    await waitFor(() => expect(onUpdateProfile).toHaveBeenCalled());
    expect(container.querySelector(".plan-schedule-panel")).toBeInTheDocument();
    expect(container.querySelector(".plan-schedule-preview")).toBeNull();
  });
});
});

describe("PlanScheduleView part 3", () => {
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

  describe("PlanScheduleView branches", () => {
const list = { id: "l1", name: "Push", exercises: [] } as unknown as WorkoutList;

it("handles an IME Escape, missing lists, same-day pick, rest pick and rotation next", async () => {
    const user = {
      id: "u1",
      schedule: { mode: "fixed", weekStartsOn: 0, fixed: { [String(new Date().getDay())]: "l1" } },
    } as never;
    const onUpdateProfile = vi.fn(async (patch: Record<string, unknown>) => ({
      id: "u1",
      schedule: patch.schedule,
    }));
    const onBack = vi.fn();
    const { container, unmount } = render(
      <PlanScheduleView user={user} workoutLists={[list]} onUpdateProfile={onUpdateProfile as never} onBack={onBack} />,
    );
    fireEvent.keyDown(window, { key: "Escape", isComposing: true });
    expect(onBack).not.toHaveBeenCalled();

    fireEvent.click(container.querySelector(".plan-schedule-picker") as HTMLElement);
    const activeDay = document.querySelector(".wheel-sheet-item.is-active") as HTMLElement;
    fireEvent.click(activeDay);
    expect(document.querySelector(".wheel-sheet")).toBeNull();

    const trigger = [...container.querySelectorAll(".routine-select-trigger")].find((el) =>
      el.textContent?.includes("Push"),
    ) as HTMLElement;
    fireEvent.click(trigger);
    const restOption = [...document.querySelectorAll(".routine-select-item")].find((item) =>
      item.textContent?.includes("Rest"),
    ) as HTMLElement;
    fireEvent.click(restOption);
    await waitFor(() => expect(onUpdateProfile).toHaveBeenCalled());
    unmount();

    const missing = {
      id: "u1",
      schedule: { mode: "fixed", weekStartsOn: 0, fixed: { [String(new Date().getDay())]: "l1" } },
    } as never;
    const second = render(
      <PlanScheduleView
        user={missing}
        workoutLists={undefined as never}
        onUpdateProfile={onUpdateProfile as never}
        onBack={vi.fn()}
      />,
    );
    await act(async () => {
      fireEvent.click(second.container.querySelectorAll(".plan-schedule-step-actions button")[1] as HTMLElement);
    });
    await waitFor(() => expect(second.container.querySelector(".plan-schedule-step-actions")).toBeInTheDocument());
    expect(second.container.textContent).toContain("Rest");
    second.unmount();

    const rotation = {
      id: "u1",
      schedule: { mode: "rotation", weekStartsOn: 0, rotation: [{ type: "rest" }], rotationStartedAt: "2026-01-05" },
    } as never;
    const third = render(
      <PlanScheduleView user={rotation} workoutLists={[list]} onUpdateProfile={onUpdateProfile as never} onBack={vi.fn()} />,
    );
    await act(async () => {
      fireEvent.click(third.container.querySelectorAll(".plan-schedule-step-actions button")[1] as HTMLElement);
    });
    await waitFor(() => expect(third.container.querySelector(".plan-schedule-step-actions")).toBeInTheDocument());
    expect(third.container.querySelector(".plan-schedule-step-of")).toBeInTheDocument();
  });

it("stays on configure when saving the week fails", async () => {
    const user = {
      id: "u1",
      schedule: { mode: "fixed", weekStartsOn: 0, fixed: {} },
    } as never;
    const onUpdateProfile = vi.fn(async () => {
      throw new Error("save failed");
    });
    const { container } = render(
      <PlanScheduleView user={user} workoutLists={[list]} onUpdateProfile={onUpdateProfile as never} onBack={vi.fn()} />,
    );
    await act(async () => {
      fireEvent.click(container.querySelectorAll(".plan-schedule-step-actions button")[1] as HTMLElement);
      await Promise.resolve();
    });
    expect(onUpdateProfile).toHaveBeenCalled();
    expect(container.querySelector(".plan-schedule-step-actions")).toBeInTheDocument();
  });
  });
});
