import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RangeTabs } from "../molecules";

import "../../utils/i18n";

describe("RangeTabs (part 1)", () => {
beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
});

describe("batch 1 molecule branches", () => {
it("RangeTabs renders with no options", () => {
    const tabs = render(<RangeTabs value={1} onChange={vi.fn()} />);
    expect(tabs.container.querySelectorAll("button")).toHaveLength(0);
  });
  });
});

describe("RangeTabs (part 2)", () => {
afterEach(() => {
  vi.useRealTimers();
});

describe("RangeTabs", () => {
it("renders plain and rendered labels and changes value", () => {
    const onChange = vi.fn();
    const options = [
      { id: "week", label: "Week" },
      { id: "month", label: "Month" },
    ];
    const { rerender } = render(<RangeTabs options={options} value="week" onChange={onChange} ariaLabel="Range" />);
    expect(screen.getByRole("group", { name: "Range" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Week" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(onChange).toHaveBeenCalledWith("month");

    rerender(
      <RangeTabs
        options={[{ id: 1, label: "one" }, { id: 2, label: "two" }]}
        value={1}
        onChange={onChange}
        renderLabel={(o) => `Range ${o.label}`}
      />,
    );
    expect(screen.getByRole("button", { name: "Range one" })).toHaveAttribute("aria-pressed", "true");
  });
  });
});
