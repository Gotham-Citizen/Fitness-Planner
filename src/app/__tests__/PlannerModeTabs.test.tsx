import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PlannerModeTabs } from "../PlannerPage/PlannerModeTabs";

import "../../utils/i18n";

describe("PlannerModeTabs (part 1)", () => {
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
it("switches planner mode tabs", () => {
    const onTabChange = vi.fn();
    const { container, rerender } = render(
      <PlannerModeTabs activeTab="exercises" onTabChange={onTabChange} />,
    );
    const group = screen.getByRole("group");
    expect(group).toHaveClass("planner-mode-tabs");
    const buttons = container.querySelectorAll<HTMLButtonElement>("button");
    expect(buttons[0]).toHaveAttribute("aria-pressed", "true");
    expect(buttons[0]).toHaveClass("on");
    expect(buttons[1]).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(buttons[1]);
    expect(onTabChange).toHaveBeenCalledWith("programs");

    rerender(<PlannerModeTabs activeTab="programs" onTabChange={onTabChange} />);
    const updated = container.querySelectorAll<HTMLButtonElement>("button");
    expect(updated[0]).not.toHaveClass("on");
    expect(updated[1]).toHaveClass("on");
  });
  });
});

describe("PlannerModeTabs (part 2)", () => {
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("remaining simple gaps", () => {
it("switches PlannerModeTabs back to exercises", () => {
    const onTabChange = vi.fn();
    const { container } = render(<PlannerModeTabs activeTab="programs" onTabChange={onTabChange} />);
    fireEvent.click(container.querySelectorAll("button")[0]);
    expect(onTabChange).toHaveBeenCalledWith("exercises");
  });
  });
});
