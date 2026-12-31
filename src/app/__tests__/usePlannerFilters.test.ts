import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { usePlannerFilters } from "../PlannerPage/usePlannerFilters";

import type {  Exercise } from "../../types/index";

describe("usePlannerFilters", () => {
const exercises = [
    { id: "1", name: "Bench Press", target: "chest", category: "chest", equipment: "barbell", difficulty: 2 },
    { id: "2", name: "Push Up", target: "chest", category: "chest", equipment: "bodyweight", difficulty: 1 },
    { id: "3", name: "Squat", target: "quads", category: "legs", equipment: "barbell", difficulty: 2 },
    { id: "4", name: "Incline Press", target: "upper-chest", category: "chest", equipment: "barbell", difficulty: 3 },
  ] as unknown as Exercise[];

afterEach(() => {
    sessionStorage.clear();
  });

it("filters by target and difficulty and clears on scope change", () => {
    const base = {
      exercises,
      selectedCategory: null,
      selected: null,
      searchQuery: "  ",
      onQueryChange: vi.fn(),
      sortAlpha: false,
      sortByDifficulty: false,
    };
    const { result, rerender } = renderHook((props) => usePlannerFilters(props as never), {
      initialProps: base as Record<string, unknown>,
    });
    expect(result.current.availableDifficulties).toEqual([1, 2, 3]);
    expect(result.current.sortedPool).toHaveLength(4);
    expect(result.current.targetItems.length).toBeGreaterThan(0);
    act(() => result.current.handleToggleDifficulty());
    expect(result.current.difficultyPickerOpen).toBe(true);
    act(() => result.current.setDifficultyFilter(1));
    expect(result.current.sortedPool).toHaveLength(1);
    act(() => result.current.handleToggleDifficulty());
    expect(result.current.difficultyFilter).toBeNull();
    expect(result.current.difficultyPickerOpen).toBe(true);
    act(() => result.current.setDifficultyPickerOpen(false));

    act(() => result.current.selectTargetFilter("chest"));
    expect(result.current.targetFilter).toBe("chest");
    expect(result.current.sortedPool).toHaveLength(2);
    expect(sessionStorage.getItem("planner-target-filter")).toContain("chest");
    act(() => result.current.selectTargetFilter(null));
    expect(result.current.targetFilter).toBeNull();

    rerender({ ...base, selected: { equipment: "custom" }, searchQuery: "bench" } as Record<string, unknown>);
    expect(base.onQueryChange).toHaveBeenCalledWith("");
    rerender({
      ...base,
      selectedCategory: { name: "chest", label: "Chest" },
      selected: { equipment: "barbell" },
      searchQuery: "",
    } as Record<string, unknown>);
    expect(result.current.chipScope).toBe(true);
    rerender({ ...base, selected: { equipment: "barbell" }, searchQuery: "" } as Record<string, unknown>);
    expect(result.current.scopeLabel).toBeTruthy();
    expect(result.current.scopedResults).toEqual([]);
    rerender({
      ...base,
      selectedTarget: { name: "chest", label: "Chest" },
      selected: { equipment: "custom" },
      searchQuery: "bench",
    } as Record<string, unknown>);
    expect(result.current.scopedResults.length).toBeGreaterThan(0);
    rerender({
      ...base,
      selectedCategory: { name: "chest", label: "Chest" },
      searchQuery: "bench",
      sortAlpha: true,
    } as Record<string, unknown>);
    expect(result.current.chipScope).toBe(false);
  });
  });
