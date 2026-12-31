import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WorkoutHistoryView } from "../organisms/WorkoutHistoryView/WorkoutHistoryView";

import i18n from "../../utils/i18n";

import type { Session } from "../../types/workout";

vi.mock("../atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
  HoldToDeleteButton: ({
    onConfirm,
    disabled,
    children,
  }: {
    onConfirm?: () => unknown;
    disabled?: boolean;
    children?: React.ReactNode;
  }) => (
    <button type="button" disabled={disabled} onClick={() => { void onConfirm?.(); }}>
      {children}
    </button>
  ),
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    media: "",
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (i18n.language !== "en") await i18n.changeLanguage("en");
});

describe("WorkoutHistoryView branches", () => {
const exercise = { id: "1", name: "Bench", image: "https://img.test/a.png", category: "chest", target: "chest" } as never;

const baseSession = (overrides: Record<string, unknown> = {}) => ({
    id: "s1",
    listName: "Push",
    startedAt: "2026-01-05T10:00:00Z",
    completedAt: "2026-01-05T11:00:00Z",
    sets: [
      { exercise_id: "1", reps: undefined, weight: 80, weight_unit: "kg" },
      { exercise_id: "1", reps: undefined, weight: 0, weight_unit: "kg" },
    ],
    ...overrides,
  });

it("covers invalid dates, null list/title, deleting and clearing states and snapshot fallbacks", async () => {
    const deleteRef: { resolve: (() => void) | null } = { resolve: null };
    const onDeleteSession = vi.fn(() => new Promise<void>((resolve) => { deleteRef.resolve = resolve; }));
    let resolveClear: (() => void) | null = null;
    const onClearAll = vi.fn(() => new Promise<void>((resolve) => { resolveClear = resolve; }));
    const sessions = [
      baseSession({
        id: "s1",
        completedAt: "bad-date",
        sets: [
          { exercise_id: "1", reps: undefined, weight: 80, weight_unit: "kg" },
          { exercise_id: "1", reps: undefined, weight: 0, weight_unit: "kg" },
          { exercise_id: "998", reps: 5, weight: 10, weight_unit: "kg", name: "Snap Name", image: "https://img.test/s.png" },
          { exercise_id: "997", reps: 5, weight: 0, weight_unit: "kg" },
        ],
      }),
      baseSession({ id: "s2" }),
    ] as never as Session[];
    const { container } = render(
      <WorkoutHistoryView
        list={null}
        sessions={sessions}
        exercises={[exercise as never] as never}
        onBack={vi.fn()}
        onOpenSummary={vi.fn()}
        onDeleteSession={onDeleteSession}
        onClearAll={onClearAll}
      />,
    );
    fireEvent.click(container.querySelectorAll(".expand-chevron")[0] as HTMLElement);
    expect(container.querySelectorAll(".history-exercise")).toHaveLength(3);
    expect(container.querySelector(".history-exercise img")).toBeInTheDocument();
    const deleteButtons = container.querySelectorAll<HTMLButtonElement>(".history-card-header button:last-child");
    fireEvent.click(deleteButtons[0]);
    await waitFor(() => expect(container.querySelectorAll(".history-card-header button:last-child")[0]).toHaveTextContent("…"));
    expect(container.querySelectorAll<HTMLButtonElement>(".history-card-header button:last-child")[1]).toBeDisabled();
    fireEvent.click(container.querySelectorAll(".history-card-header button:last-child")[0] as HTMLElement);
    expect(onDeleteSession).toHaveBeenCalledTimes(1);
    deleteRef.resolve?.();
    await waitFor(() => expect(container.querySelectorAll(".history-card-header button:last-child")[0]).not.toHaveTextContent("…"));

    const clearButton = container.querySelector(".history-header button:last-child") as HTMLElement;
    await act(async () => { fireEvent.click(clearButton); });
    expect(container.querySelector(".history-header button:last-child")).toBeDisabled();
    fireEvent.click(container.querySelector(".history-header button:last-child") as HTMLElement);
    expect(onClearAll).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveClear?.();
      await Promise.resolve();
    });
    await waitFor(() => expect(container.querySelector(".history-header button:last-child")).not.toBeDisabled());
  });

it("collapses cards, handles duplicate list ids, list names and deleting a collapsed session", async () => {
    const onDeleteSession = vi.fn().mockResolvedValue(undefined);
    const list = {
      id: "l1",
      name: "Push",
      exercises: [{ id: "1", name: "Bench" }, { id: "1", name: "Bench" }],
    };
    const sessions = [
      baseSession({ id: "s1", listName: "Push" }),
      baseSession({ id: "s2", listName: undefined }),
    ];
    const { container } = render(
      <WorkoutHistoryView
        list={list as never}
        sessions={sessions as never}
        onBack={vi.fn()}
        onOpenSummary={vi.fn()}
        onDeleteSession={onDeleteSession}
        showListNames
      />,
    );
    expect(container.querySelectorAll(".history-card-title")).toHaveLength(1);
    expect(container.querySelector(".history-card-title")).toHaveTextContent("Push");
    const chevrons = container.querySelectorAll(".expand-chevron");
    fireEvent.click(chevrons[0] as HTMLElement);
    expect(container.querySelector(".history-card-detail")).toBeInTheDocument();
    fireEvent.click(chevrons[0] as HTMLElement);
    expect(container.querySelector(".history-card-detail")).toBeNull();
    const deleteButtons = container.querySelectorAll<HTMLButtonElement>(".history-card-header button:last-child");
    fireEvent.click(deleteButtons[1]);
    await waitFor(() => expect(onDeleteSession).toHaveBeenCalledWith("s2"));
    await waitFor(() => expect(deleteButtons[1]).not.toHaveTextContent("…"));
  });
  });
