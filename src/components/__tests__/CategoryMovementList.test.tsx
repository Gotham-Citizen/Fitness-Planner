import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CategoryMovementList } from "../organisms";

import "../../utils/i18n";

import type {  Exercise } from "../../types/index";

const makeExercise = (id: string, name: string, target: string, category = "chest"): Exercise =>
  ({ id, name, target, category, equipment: "barbell" }) as Exercise;

const chestExercise = makeExercise("e1", "Bench Press", "pectorals");

const tricepsExercise = makeExercise("e2", "Triceps Pushdown", "triceps");

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("CategoryMovementList", () => {
const category = {
    name: "chest",
    label: "Chest",
    count: 2,
    targets: [
      { name: "pectorals", label: "Pectorals", count: 1, exercises: [chestExercise] },
      { name: "triceps", label: "Triceps", count: 1, exercises: [tricepsExercise] },
    ],
  };

it("uses the category targets when no exercises are passed", () => {
    render(<CategoryMovementList category={category as never} onSelectExercise={vi.fn()} />);
    expect(screen.getAllByText(/Pectorals/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Triceps/).length).toBeGreaterThan(0);
  });

it("handles targets with no exercise array and empty counts", () => {
    const sparse = {
      ...category,
      targets: [
        { name: "pectorals", label: "Pectorals", count: 0 },
        { name: "triceps", label: "Triceps", count: 1, exercises: [tricepsExercise] },
      ],
    };
    render(<CategoryMovementList category={sparse as never} onSelectExercise={vi.fn()} />);
    expect(screen.getAllByText(/Triceps/).length).toBeGreaterThan(0);
  });

it("filters passed exercises by category and drops targets without matches", () => {
    const mixed = [
      chestExercise,
      tricepsExercise,
      makeExercise("e3", "Bodyweight Row", "lats", "back"),
      makeExercise("e4", "No Target", ""),
    ];
    render(
      <CategoryMovementList
        category={{
          name: "chest",
          label: "Chest",
          count: 2,
          targets: [
            { name: "pectorals", label: "Pectorals", count: 1, exercises: [] },
            { name: "lats", label: "Lats", count: 0, exercises: [] },
          ],
        } as never}
        exercises={mixed}
        quickAddListId="l1"
        addedIds={new Set(["e1"])}
        onSelectExercise={vi.fn()}
        onSaveExercise={vi.fn()}
      />,
    );
    expect(screen.getByText(/Pectorals/)).toBeInTheDocument();
    expect(screen.queryByText(/Lats/)).toBeNull();
    expect(document.querySelectorAll(".movement-card")).toHaveLength(1);
  });
  });
