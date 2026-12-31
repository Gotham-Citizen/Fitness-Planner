import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PlannerContent } from "../PlannerPage/PlannerContent";

vi.mock("../PlannerPage/PlannerMain", () => ({ PlannerMain: () => <div>Main</div> }));
vi.mock("../PlannerPage/PlannerModeTabs", () => ({
  PlannerModeTabs: () => (
    <div data-swipe-group="tabs">
      <button type="button">Tabs</button>
    </div>
  ),
}));
vi.mock("../../components/molecules/SearchBar/SearchBar", () => ({ SearchBar: () => null }));
vi.mock("../../components/organisms/ProgramsView/ProgramsView", () => ({
  ProgramsView: () => <div>Programs</div>,
}));

const matchMedia = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const contentProps = (overrides: Record<string, unknown> = {}) => ({
  activeTab: "exercises" as const,
  onTabChange: vi.fn(),
  exercises: [],
  workoutLists: [],
  questionnaire: null,
  authenticated: false,
  onSelectExercise: vi.fn(),
  onSaveExercise: vi.fn(),
  searchQuery: "",
  onQueryChange: vi.fn(),
  onClearSearch: vi.fn(),
  hasQuery: false,
  toolbar: null,
  scopedResults: [],
  quickAddListId: null,
  addedIds: null,
  scopeLabel: "",
  selectedTarget: null,
  selectedCategory: null,
  selected: null,
  sortedPool: [],
  pageSort: "default",
  difficultyFilter: null,
  targetFilter: null,
  lang: "en",
  ...overrides,
});

const swipe = (strip: Element, fromX: number, toX: number) => {
  fireEvent.pointerDown(strip, { button: 0, pointerId: 1, clientX: fromX, clientY: 100 });
  fireEvent.pointerMove(strip, { pointerId: 1, clientX: toX, clientY: 100 });
  fireEvent.pointerUp(strip, { pointerId: 1, clientX: toX, clientY: 100 });
};

describe("PlannerContent tab swipe branches", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", vi.fn(() => matchMedia(true)));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("maps a swipe from the exercises tab to programs and back", () => {
    const toPrograms = contentProps({ activeTab: "exercises" });
    const first = render(<PlannerContent {...(toPrograms as unknown as Parameters<typeof PlannerContent>[0])} />);
    const firstRoot = first.container.querySelector(".swipe-switch") as HTMLElement;
    Object.defineProperty(firstRoot, "clientWidth", { value: 300, configurable: true });
    swipe(first.container.querySelector("[data-swipe-group]") as HTMLElement, 260, 60);
    expect(toPrograms.onTabChange).toHaveBeenCalledWith("programs");
    first.unmount();

    const toExercises = contentProps({ activeTab: "programs" });
    const second = render(<PlannerContent {...(toExercises as unknown as Parameters<typeof PlannerContent>[0])} />);
    const secondRoot = second.container.querySelector(".swipe-switch") as HTMLElement;
    Object.defineProperty(secondRoot, "clientWidth", { value: 300, configurable: true });
    expect(second.container.textContent).toContain("Programs");
    swipe(second.container.querySelector("[data-swipe-group]") as HTMLElement, 60, 260);
    expect(toExercises.onTabChange).toHaveBeenCalledWith("exercises");
  });
});
