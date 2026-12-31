import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EditWorkoutView } from "../organisms";

import "../../utils/i18n";

import type { Exercise, WorkoutList, WorkoutListExercise } from "../../types/index"

describe("EditWorkoutView (part 1)", () => {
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

const stubMatchMedia = ({ small = false }: { small?: boolean } = {}) => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => {
      if (query.includes("max-width: 900px")) return mediaQuery(small);
      if (query.includes("max-width")) return mediaQuery(false);
      return mediaQuery(true);
    }),
  );
};

const exercise: Exercise = {
  id: 1,
  name: "Bench Press",
  category: "chest",
  target: "pectorals",
  equipment: "barbell",
  image: null,
  gif_url: null,
};

const listExercise = (overrides: Partial<WorkoutListExercise> = {}): WorkoutListExercise => ({
  ...exercise,
  restSecs: 90,
  restEnabled: true,
  rirEnabled: true,
  prescribedSets: 3,
  prescribedReps: "6-8",
  ...overrides,
});

const makeList = (exercises: WorkoutListExercise[] = [listExercise()]): WorkoutList => ({
  id: "l1",
  name: "Push day",
  exercises,
});

beforeEach(() => {
  stubMatchMedia();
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

describe("EditWorkoutView", () => {
const setup = (overrides: Partial<Parameters<typeof EditWorkoutView>[0]> = {}) => {
    const onClose = vi.fn();
    const onAddExercise = vi.fn();
    const onCreateCustom = vi.fn();
    const onRemoveExercise = vi.fn();
    const onUpdateSettings = vi.fn();
    const onReorderExercises = vi.fn();
    const onRenameList = vi.fn(async () => ({ id: "l1", name: "Renamed", exercises: [] }));
    const onRemoveList = vi.fn();
    const result = render(
      <EditWorkoutView
        list={makeList([
          listExercise(),
          listExercise({
            id: 2,
            name: "Running",
            category: "cardio",
            rirEnabled: false,
            image: "/media/run.png",
            gif_url: null,
            restEnabled: false,
            restSecs: 30,
            prescribedSets: null,
            prescribedReps: null,
          }),
          listExercise({
            id: 3,
            name: "Stretch",
            category: "upper legs",
            rirEnabled: false,
            image: null,
            gif_url: "/media/stretch.gif",
            prescribedSets: 2,
            prescribedReps: null,
          }),
        ])}
        onClose={onClose}
        onAddExercise={onAddExercise}
        onCreateCustom={onCreateCustom}
        onRemoveExercise={onRemoveExercise}
        onUpdateSettings={onUpdateSettings}
        onReorderExercises={onReorderExercises}
        onRenameList={onRenameList}
        onRemoveList={onRemoveList}
        {...overrides}
      />,
    );
    return {
      ...result,
      onClose,
      onAddExercise,
      onCreateCustom,
      onRemoveExercise,
      onUpdateSettings,
      onReorderExercises,
      onRenameList,
      onRemoveList,
    };
  };

it("runs page actions, reorder nudges, effort toggles and row settings", () => {
    const callbacks = setup();
    const { container } = callbacks;
    expect(container.querySelectorAll(".edit-workout-row")).toHaveLength(3);
    expect(container.querySelector(".edit-workout-rx")).toHaveTextContent("3 × 6-8 reps");
    expect(container.querySelectorAll(".edit-workout-row img")).toHaveLength(1);
    expect(container.querySelectorAll(".workout-exercise-placeholder")).toHaveLength(2);

    const addButtons = container.querySelectorAll<HTMLButtonElement>(".edit-workout-add-row button");
    fireEvent.click(addButtons[0]);
    fireEvent.click(addButtons[1]);
    expect(callbacks.onAddExercise).toHaveBeenCalledWith(expect.objectContaining({ id: "l1" }));
    expect(callbacks.onCreateCustom).toHaveBeenCalledWith(expect.objectContaining({ id: "l1" }));

    const down = container.querySelector(
      '.edit-workout-row .reorder-controls-btn[data-move="down"] button',
    ) as HTMLElement;
    fireEvent.click(down);
    expect(callbacks.onReorderExercises).toHaveBeenCalledWith("l1", ["2", "1", "3"]);

    const rows = container.querySelectorAll(".edit-workout-row");
    expect(rows[0].querySelector(".rir-toggle")).toHaveAttribute("aria-pressed", "true");
    expect(rows[0].querySelector(".rir-hint")).toHaveTextContent(/RIR/);
    fireEvent.click(rows[0].querySelector(".rir-toggle") as HTMLElement);
    expect(callbacks.onUpdateSettings).toHaveBeenCalledWith("l1", 1, { rirEnabled: false });
    expect(rows[1].querySelector(".rir-toggle")).toBeNull();
    expect(rows[1].querySelector(".rir-hint")).toHaveTextContent(/RIR/);

    fireEvent.click(container.querySelector(".edit-workout-back") as HTMLElement);
    expect(callbacks.onClose).toHaveBeenCalled();

    fireEvent.click(container.querySelector(".edit-workout-rename-button") as HTMLElement);
    const dialog = document.querySelector(".rename-dialog") as HTMLElement;
    expect(dialog).toBeInTheDocument();
    const input = dialog.querySelector("input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Renamed" } });
    fireEvent.click(dialog.querySelectorAll("button")[0]);
    expect(dialog).not.toBeInTheDocument();
  });

it("commits a rename, selects and turns off rest, and handles rpe and off effort modes", async () => {
    const callbacks = setup({ effortScale: "rpe" });
    const { container, rerender } = callbacks;
    const rows = container.querySelectorAll(".edit-workout-row");
    expect(rows[0].querySelector(".edit-workout-rir")).toHaveTextContent(/RPE/);
    expect(rows[0].querySelector(".rir-toggle")).toHaveTextContent(/RPE/);
    expect(rows[2].querySelector(".rir-hint")).toHaveTextContent(/RPE/);

    fireEvent.click(container.querySelector(".edit-workout-rename-button") as HTMLElement);
    const dialog = document.querySelector(".rename-dialog") as HTMLElement;
    const input = dialog.querySelector("input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "  Renamed  " } });
    const save = [...dialog.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Save name"),
    ) as HTMLButtonElement;
    fireEvent.click(save);
    await waitFor(() =>
      expect(callbacks.onRenameList).toHaveBeenCalledWith("l1", "Renamed", {
        checkConflict: true,
        ignoreId: "l1",
      }),
    );

    const restPill = rows[0].querySelector(".rest-time-display") as HTMLElement;
    expect(restPill).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(restPill);
    const picker = document.querySelector(".rest-time-picker--sheet") as HTMLElement;
    expect(picker).toBeInTheDocument();
    fireEvent.click(picker.querySelector(".rest-time-picker__item.is-active") as HTMLElement);
    expect(callbacks.onUpdateSettings).toHaveBeenCalledWith("l1", 1, {
      restSecs: 90,
      restEnabled: true,
    });
    expect(document.querySelector(".rest-time-picker--sheet")).toBeNull();

    fireEvent.click(rows[0].querySelector(".rest-time-display") as HTMLElement);
    const secondPicker = document.querySelector(".rest-time-picker--sheet") as HTMLElement;
    const list = secondPicker.querySelector(".rest-time-picker__list") as HTMLElement;
    list.scrollTo = vi.fn();
    const offItem = secondPicker.querySelectorAll(".rest-time-picker__item")[0] as HTMLElement;
    fireEvent.click(offItem);
    fireEvent.click(secondPicker.querySelectorAll(".rest-time-picker__item")[0] as HTMLElement);
    expect(callbacks.onUpdateSettings).toHaveBeenCalledWith("l1", 1, { restEnabled: false });

    rerender(
      <EditWorkoutView
        list={makeList([listExercise()])}
        onClose={callbacks.onClose}
        onUpdateSettings={callbacks.onUpdateSettings}
        effortScale="off"
      />,
    );
    expect(container.querySelector(".edit-workout-rir")).toBeNull();
    expect(container.querySelector(".rir-toggle")).toBeNull();
  });

it("handles empty, missing and rest-disabled lists", () => {
    const { container, rerender } = render(
      <EditWorkoutView list={makeList([])} onClose={vi.fn()} />,
    );
    expect(container.querySelector(".edit-workout-empty")).toBeInTheDocument();

    rerender(<EditWorkoutView list={null} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();

    rerender(
      <EditWorkoutView
        list={makeList([
          listExercise({
            restEnabled: false,
            restSecs: 9999,
            rirEnabled: false,
            category: "cardio",
          }),
        ])}
        onClose={vi.fn()}
      />,
    );
    expect(container.querySelector(".rest-time-display")).toHaveTextContent("Off");
    expect(container.querySelector(".rir-hint")).toBeInTheDocument();
  });

it("removes a row with undo and commits after the undo window", () => {
    vi.useFakeTimers();
    const onRemoveExercise = vi.fn();
    const { container } = render(
      <EditWorkoutView
        list={makeList([listExercise(), listExercise({ id: 2, name: "Squat" })])}
        onClose={vi.fn()}
        onRemoveExercise={onRemoveExercise}
      />,
    );
    const firstRow = container.querySelector(".edit-workout-row") as HTMLElement;
    fireEvent.click(firstRow.querySelector(".edit-workout-row-remove") as HTMLElement);
    expect(container.querySelectorAll(".edit-workout-row")).toHaveLength(1);
    expect(container.querySelector(".app-snackbar")).toHaveTextContent("Deleted");
    expect(onRemoveExercise).not.toHaveBeenCalled();

    fireEvent.click(container.querySelector(".app-snackbar__action") as HTMLElement);
    expect(container.querySelectorAll(".edit-workout-row")).toHaveLength(2);
    expect(container.querySelector(".app-snackbar")).toBeNull();

    fireEvent.click(
      (container.querySelector(".edit-workout-row") as HTMLElement).querySelector(
        ".edit-workout-row-remove",
      ) as HTMLElement,
    );
    fireEvent.click(
      (container.querySelector(".edit-workout-row") as HTMLElement).querySelector(
        ".edit-workout-row-remove",
      ) as HTMLElement,
    );
    act(() => vi.advanceTimersByTime(5000));
    expect(onRemoveExercise).toHaveBeenCalled();
  });
  });
});

describe("EditWorkoutView (part 2)", () => {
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
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(false)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("EditWorkoutView branch edges", () => {
  it("renders with touch long-press reordering enabled", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => mediaQuery(query.includes("max-width: 1023.98px"))),
    );
    const { container } = render(
      <EditWorkoutView
        list={{ id: "l1", name: "Push", exercises: [] } as never}
        onClose={vi.fn()}
      />,
    );
    expect(container.querySelector(".edit-workout-page")).toBeInTheDocument();
  });

  it("confirms list deletion after holding the delete button", () => {
    vi.useFakeTimers();
    const onRemoveList = vi.fn();
    const { container } = render(
      <EditWorkoutView
        list={{ id: "l1", name: "Push", exercises: [] } as never}
        onClose={vi.fn()}
        onRemoveList={onRemoveList}
      />,
    );
    const del = container.querySelector(".edit-workout-delete") as HTMLElement;
    fireEvent.keyDown(del, { key: " " });
    act(() => { vi.advanceTimersByTime(3000); });
    expect(onRemoveList).toHaveBeenCalledWith("l1");
  });
});
});
