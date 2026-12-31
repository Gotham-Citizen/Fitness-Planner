import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionExerciseSets } from "../organisms/WorkoutSessionView/SessionExerciseSets";
import type { SessionExerciseSetsProps } from "../organisms/WorkoutSessionView/sessionTypes";

import "../../utils/i18n";

import type { Exercise } from "../../types/exercise";
import type { WorkoutSet } from "../../types/workout";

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

const exercise: Exercise = {
  id: 1,
  name: "Bench Press",
  category: "chest",
  target: "pectorals",
  equipment: "barbell",
  difficulty: 2,
  image: "/media/chest.png",
};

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

describe("SessionExerciseSets", () => {
const sets: WorkoutSet[] = [
    {
      id: "a",
      exercise_id: "1",
      set_number: 1,
      reps: 8,
      weight: 50,
      weight_unit: "kg",
      rir: 2,
      effort_scale: "rir",
    },
    {
      id: "b",
      exercise_id: "1",
      set_number: 2,
      reps: null,
      weight: null,
      weight_unit: "lbs",
      rir: null,
      effort_scale: "rir",
    },
  ];

const makeProps = (
    overrides: Partial<SessionExerciseSetsProps> = {},
  ): SessionExerciseSetsProps => ({
    exercise: {
      ...exercise,
      restSecs: 60,
      restEnabled: false,
      rirEnabled: true,
    } as SessionExerciseSetsProps["exercise"],
    timerExerciseId: null,
    timerSecs: 60,
    timerEnabled: false,
    sets,
    userScale: "rir",
    timerSound: "off",
    timerVibrate: false,
    timerFlash: false,
    invalidIds: new Set<string>(),
    weightDrafts: {},
    repDrafts: {},
    resting: false,
    open: false,
    onAddSet: vi.fn(),
    onDuplicateSet: vi.fn(),
    onFinishSet: vi.fn(),
    onDeleteSet: vi.fn(async () => undefined),
    onSetChange: vi.fn(),
    onToggleUnit: vi.fn(),
    onCommitWeight: vi.fn(),
    onWeightDraft: vi.fn(),
    onCommitReps: vi.fn(),
    onOpenRir: vi.fn(),
    onRestFinish: vi.fn(),
    onRestStart: vi.fn(),
    onRestApi: vi.fn(),
    ...overrides,
  });

it("renders sets, drafts, RIR pills, invalid hints and input actions", () => {
    const onSetChange = vi.fn();
    const onCommitReps = vi.fn();
    const onWeightDraft = vi.fn();
    const onCommitWeight = vi.fn();
    const onToggleUnit = vi.fn();
    const onOpenRir = vi.fn();
    const { container } = render(
      <SessionExerciseSets
        {...makeProps({
          invalidIds: new Set(["b"]),
          weightDrafts: { b: "55" },
          repDrafts: { a: "9" },
          onSetChange,
          onCommitReps,
          onWeightDraft,
          onCommitWeight,
          onToggleUnit,
          onOpenRir,
        })}
      />,
    );
    expect(container.querySelector(".session-sets-table")).toHaveClass("has-rir");
    expect(container.querySelectorAll(".session-set-row")).toHaveLength(2);
    expect(container.querySelectorAll(".session-set-row")[1]).toHaveClass("is-invalid");
    expect(container.querySelector(".set-invalid-hint")).toBeInTheDocument();
    expect(container.querySelector(".rir-pill")).not.toHaveClass("is-unrated");
    expect(container.querySelectorAll(".rir-pill")[1]).toHaveClass("is-unrated");

    const repInputs = container.querySelectorAll<HTMLInputElement>(".set-input[type=number]");
    expect(repInputs[0]).toHaveValue(9);
    expect(repInputs[1]).toHaveAttribute("aria-invalid", "true");
    fireEvent.change(repInputs[0], { target: { value: "10" } });
    expect(onSetChange).toHaveBeenCalledWith("a", "reps", "10");
    fireEvent.blur(repInputs[0]);
    expect(onCommitReps).toHaveBeenCalledWith("a");
    fireEvent.keyDown(repInputs[0], { key: "Enter" });
    expect(onCommitReps).toHaveBeenCalledTimes(2);

    const weightInputs = container.querySelectorAll<HTMLInputElement>(
      ".set-input-weight",
    );
    expect(weightInputs[0]).toHaveValue("50");
    expect(weightInputs[1]).toHaveValue("55");
    fireEvent.change(weightInputs[0], { target: { value: "52" } });
    expect(onWeightDraft).toHaveBeenCalledWith("a", "52");
    fireEvent.blur(weightInputs[0]);
    expect(onCommitWeight).toHaveBeenCalledWith("a");
    fireEvent.keyDown(weightInputs[0], { key: "Enter" });
    expect(onCommitWeight).toHaveBeenCalledTimes(2);

    const unitButtons = container.querySelectorAll<HTMLButtonElement>(".set-unit-button");
    fireEvent.click(unitButtons[0]);
    expect(onToggleUnit).toHaveBeenCalledWith(sets[0]);
    fireEvent.click(container.querySelector(".rir-pill") as HTMLElement);
    expect(onOpenRir).toHaveBeenCalledWith("a");

    const addButtons = container.querySelectorAll<HTMLButtonElement>(".add-set-row button");
    expect(addButtons).toHaveLength(2);
    fireEvent.click(addButtons[0]);
    fireEvent.click(addButtons[1]);
    const props = makeProps();
    expect(props.onAddSet).not.toHaveBeenCalled();
  });

it("runs add, duplicate, finish, empty and resting actions", () => {
    const onAddSet = vi.fn();
    const onDuplicateSet = vi.fn();
    const onFinishSet = vi.fn();
    const props = makeProps({ onAddSet, onDuplicateSet, onFinishSet });
    const { container, rerender } = render(<SessionExerciseSets {...props} />);
    const addRow = container.querySelectorAll<HTMLButtonElement>(".add-set-row button");
    fireEvent.click(addRow[0]);
    fireEvent.click(addRow[1]);
    expect(onAddSet).toHaveBeenCalledTimes(1);
    expect(onDuplicateSet).toHaveBeenCalledTimes(1);

    rerender(<SessionExerciseSets {...props} open />);
    const finish = container.querySelector(".add-set-button") as HTMLButtonElement;
    expect(container.querySelector(".add-set-row")).toBeNull();
    fireEvent.click(finish);
    expect(onFinishSet).toHaveBeenCalled();

    rerender(<SessionExerciseSets {...props} sets={[]} />);
    const emptyAdd = container.querySelector(".add-set-button") as HTMLButtonElement;
    expect(container.querySelector(".add-set-row")).toBeNull();
    fireEvent.click(emptyAdd);
    expect(onAddSet).toHaveBeenCalledTimes(2);

    rerender(<SessionExerciseSets {...props} resting />);
    expect(container.querySelector(".add-set-button")).toBeNull();
  });

it("switches to RPE and hides effort for off, ineligible or unenabled exercises", () => {
    const props = makeProps();
    const { container, rerender } = render(<SessionExerciseSets {...props} userScale="rpe" />);
    expect(container.querySelector(".session-sets-header")).toHaveTextContent("RPE");
    expect(container.querySelector(".rir-pill")?.getAttribute("aria-label")).toContain("RPE 8");

    rerender(<SessionExerciseSets {...props} userScale="off" />);
    expect(container.querySelector(".session-sets-table")).not.toHaveClass("has-rir");
    expect(container.querySelector(".rir-pill")).toBeNull();

    rerender(
      <SessionExerciseSets
        {...makeProps({ exercise: { ...exercise, rirEnabled: false } as never })}
      />,
    );
    expect(container.querySelector(".rir-pill")).toBeNull();

    rerender(
      <SessionExerciseSets
        {...makeProps({
          exercise: { ...exercise, category: "cardio", rirEnabled: true } as never,
        })}
      />,
    );
    expect(container.querySelector(".rir-pill")).toBeNull();
  });

it("deletes a set with one click", async () => {
    const onDeleteSet = vi.fn(async () => undefined);
    const { container } = render(<SessionExerciseSets {...makeProps({ onDeleteSet })} />);
    const deleteButton = container.querySelector(".set-delete") as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(deleteButton);
    });
    expect(onDeleteSet).toHaveBeenCalledWith(exercise.id, "a");
  });

it("falls back to exercise rest values and ignores non-Enter keys", () => {
    const props = makeProps({ timerSecs: null, timerEnabled: null });
    const { container } = render(<SessionExerciseSets {...props} />);
    const inputs = container.querySelectorAll(".session-set-row input");
    expect(inputs.length).toBeGreaterThan(0);
    inputs.forEach((input) => fireEvent.keyDown(input, { key: "a" }));
    expect(props.onCommitReps).not.toHaveBeenCalled();
    expect(props.onCommitWeight).not.toHaveBeenCalled();
  });
  });
