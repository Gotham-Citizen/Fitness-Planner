import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WorkoutsPage } from "../WorkoutsPage/WorkoutsPage";

import "../../utils/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const workoutList = { id: "l1", name: "Push Day", exercises: [{ id: "1", name: "Bench Press" }] };

describe("WorkoutsPage", () => {
it("renders lists, recovery sidebar and the goals prompt", () => {
    const props = {
      banner: null,
      workoutLists: [workoutList as never],
      recovery: [],
      recoveryLoading: false,
      startingSession: false,
      onOpenExercise: vi.fn(),
      onCreateList: vi.fn().mockResolvedValue(null),
      onRenameList: vi.fn().mockResolvedValue(null),
      onEditWorkout: vi.fn(),
      onAddExercises: vi.fn(),
      onStartSession: vi.fn(),
      onHistory: vi.fn(),
      onSelectMuscle: vi.fn(),
      showGoalsPrompt: true,
      onOpenQuestionnaire: vi.fn(),
      onOpenPresets: vi.fn(),
    };
    render(<WorkoutsPage {...props} />);
    expect(document.querySelector(".workouts-view")).toBeInTheDocument();
    expect(document.querySelector(".goals-prompt")).toBeInTheDocument();
    fireEvent.click(document.querySelector(".workout-list-actions button") as HTMLElement);
  });

it("renders the empty list state without the prompt", () => {
    render(
      <WorkoutsPage
        banner={null}
        workoutLists={[]}
        recovery={[]}
        recoveryLoading
        startingSession={false}
        onOpenExercise={vi.fn()}
        onCreateList={vi.fn().mockResolvedValue(null)}
        onRenameList={vi.fn().mockResolvedValue(null)}
        onEditWorkout={vi.fn()}
        onAddExercises={vi.fn()}
        onStartSession={vi.fn()}
        onHistory={vi.fn()}
        onSelectMuscle={vi.fn()}
        showGoalsPrompt={false}
        onOpenQuestionnaire={vi.fn()}
        onOpenPresets={vi.fn()}
      />,
    );
    expect(document.querySelector(".workouts-empty")).toBeInTheDocument();
    expect(document.querySelector(".goals-prompt")).toBeNull();
  });
  });
