import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PlannerToolbar } from "../PlannerPage/PlannerToolbar";

import "../../utils/i18n";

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
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AppShell and planner controls", () => {
it("shows and runs planner toolbar controls", () => {
    const onClearScope = vi.fn();
    const onToggleSortAlpha = vi.fn();
    const onToggleDifficulty = vi.fn();
    const onSelectTargetFilter = vi.fn();
    const base = {
      hasExercises: true,
      scopeActive: false,
      onClearScope,
      sortAlpha: false,
      onToggleSortAlpha,
      difficultyFilter: null,
      difficultyLabel: (level: number) => `Level ${level}`,
      onToggleDifficulty,
      chipScope: false,
      targetItems: [
        { value: "chest", label: "Chest" },
        { value: "back", label: "Back" },
      ],
      targetFilter: null,
      onSelectTargetFilter,
    };
    const { container, rerender } = render(<PlannerToolbar {...base} />);
    expect(container.querySelector(".clear-scope-toggle")).toBeNull();
    fireEvent.click(container.querySelector(".sort-alpha-toggle") as HTMLElement);
    fireEvent.click(container.querySelector(".sort-difficulty-toggle") as HTMLElement);
    expect(onToggleSortAlpha).toHaveBeenCalled();
    expect(onToggleDifficulty).toHaveBeenCalled();
    expect(container.querySelector(".jelly-radio")).toBeNull();

    rerender(<PlannerToolbar {...base} hasExercises={false} />);
    expect(container).toBeEmptyDOMElement();

    rerender(
      <PlannerToolbar
        {...base}
        scopeActive
        sortAlpha
        difficultyFilter={2}
        chipScope
        targetFilter="chest"
      />,
    );
    fireEvent.click(container.querySelector(".clear-scope-toggle") as HTMLElement);
    expect(onClearScope).toHaveBeenCalled();
    expect(container.querySelector(".sort-alpha-toggle")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const difficulty = container.querySelector(".sort-difficulty-toggle") as HTMLElement;
    expect(difficulty).toHaveClass("is-active");
    expect(difficulty).toHaveTextContent("Level 2");
    expect(difficulty).not.toHaveAttribute("aria-haspopup");
    const radios = screen.getAllByRole("radio");
    expect(radios.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(radios[radios.length - 1]);
    expect(onSelectTargetFilter).toHaveBeenCalledWith("back");
    fireEvent.click(radios[0]);
    expect(onSelectTargetFilter).toHaveBeenLastCalledWith(null);
  });
  });
