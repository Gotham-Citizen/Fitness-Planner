import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PlannerMain } from "../PlannerPage/PlannerMain";

import "../../utils/i18n";

import type {  Exercise } from "../../types/index";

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

describe("PlannerMain", () => {
const props = () => ({
    hasQuery: false,
    exercises,
    searchQuery: "",
    scopedResults: exercises,
    toolbar: <div data-testid="toolbar" />,
    onSelectExercise: vi.fn(),
    onSaveExercise: vi.fn(),
    quickAddListId: null,
    addedIds: null,
    onClearSearch: vi.fn(),
    scopeLabel: "All",
    selectedTarget: null,
    selectedCategory: null,
    selected: null,
    sortedPool: exercises,
    pageSort: "default",
    difficultyFilter: null,
    targetFilter: null,
    lang: "en",
  });

it("renders search, target, category, equipment, all and loading states", () => {
    const base = props();
    const search = render(<PlannerMain {...base} hasQuery searchQuery="bench" />);
    expect(document.querySelector(".movement-list-title")).toBeInTheDocument();
    search.unmount();

    const target = render(<PlannerMain {...base} selectedTarget={{ name: "chest", label: "Chest" } as never} />);
    expect(document.querySelector(".movement-list")).toBeInTheDocument();
    target.unmount();

    const category = render(
      <PlannerMain {...base} selectedCategory={{ name: "chest", label: "Chest", targets: [{ name: "chest" }] } as never} />,
    );
    expect(document.querySelector(".movement-list")).toBeInTheDocument();
    category.unmount();

    const custom = render(<PlannerMain {...base} selected={{ equipment: "custom" }} />);
    expect(document.querySelector(".movement-list")).toBeInTheDocument();
    custom.unmount();

    const all = render(<PlannerMain {...base} />);
    expect(document.querySelector(".movement-list")).toBeInTheDocument();
    all.unmount();

    render(<PlannerMain {...base} exercises={null} />);
    expect(document.querySelector(".loading")).toBeInTheDocument();
  });
  });
