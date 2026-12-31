import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { WorkoutListIcon } from "../atoms";

import "../../utils/i18n";

describe("WorkoutListIcon (part 1)", () => {
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("atoms", () => {
it("updates the workout list icon badge and handles arrival", () => {
    const animate = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    const { container, rerender } = render(<WorkoutListIcon exerciseCount={2} />);
    expect(screen.getByText("2")).toBeInTheDocument();
    const glyph = container.querySelector(".workout-list-icon-glyph") as HTMLElement;
    glyph.animate = animate;
    act(() => {
      container.querySelector(".workout-list-icon")?.dispatchEvent(new Event("workout-list-icon-arrive"));
    });
    expect(animate).toHaveBeenCalled();
    rerender(<WorkoutListIcon exerciseCount={0} />);
    expect(screen.queryByText("0")).toBeNull();
  });
  });
});

describe("WorkoutListIcon (part 2)", () => {
beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
});

describe("batch 1 atom fallbacks", () => {
it("WorkoutListIcon keeps a custom class", () => {
    const { container } = render(<WorkoutListIcon exerciseCount={2} className="extra" />);
    expect(container.querySelector(".workout-list-icon")).toHaveClass("extra");
  });
  });
});
