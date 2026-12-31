import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SegmentedToggle } from "../atoms";

import "../../utils/i18n";

describe("SegmentedToggle part 1", () => {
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
it("SegmentedToggle renders with no options", () => {
    const toggle = render(<SegmentedToggle value="a" />);
    expect(toggle.container.querySelectorAll("button")).toHaveLength(0);
  });
  });
});

describe("SegmentedToggle part 2", () => {
  describe("SegmentedToggle branch edges", () => {
  it("renders lowercase labels for plain string options", () => {
    const onPick = vi.fn();
    render(<SegmentedToggle value="kg" options={["kg", "lbs"]} onPick={onPick} />);
    const button = screen.getByRole("button", { name: "lbs" });
    expect(button).toBeInTheDocument();
    fireEvent.click(button);
    expect(onPick).toHaveBeenCalledWith("lbs");
  });
});
});

describe("SegmentedToggle part 3", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

  describe("atoms", () => {
it("toggles segmented options and reports picks", () => {
    const onPick = vi.fn();
    render(
      <SegmentedToggle
        options={["kg", { value: "lbs", label: "Pounds" }]}
        value="kg"
        onPick={onPick}
        uppercase
        ariaLabel="Unit"
        disableSelected={false}
      />,
    );
    const group = screen.getByRole("group", { name: "Unit" });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "KG" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Pounds" }));
    expect(onPick).toHaveBeenCalledWith("lbs");
  });
  });
});
