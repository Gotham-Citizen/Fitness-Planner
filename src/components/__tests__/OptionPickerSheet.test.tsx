import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OptionPickerSheet } from "../molecules/OptionPickerSheet/OptionPickerSheet";

import "../../utils/i18n";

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
it("OptionPickerSheet renders an empty option list", () => {
    render(<OptionPickerSheet title="Pick" />);
    expect(document.querySelector(".menu-list")).toBeInTheDocument();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

it("applies an option class name and picks an inactive option", () => {
    const onPick = vi.fn();
    render(
      <OptionPickerSheet
        title="Pick"
        value="a"
        onPick={onPick}
        options={[
          { value: "a", label: "A", className: "custom-opt" },
          { value: "b", label: "B" },
        ]}
      />,
    );
    expect(screen.getByRole("button", { name: "A" })).toHaveClass("custom-opt");
    screen.getByRole("button", { name: "B" }).click();
    expect(onPick).toHaveBeenCalledWith("b");
  });
  });
