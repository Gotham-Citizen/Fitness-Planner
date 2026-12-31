import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DragHandle } from "../atoms";

import "../../utils/i18n";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("atoms", () => {
it("nudges drag handles from the keyboard", () => {
    const onNudge = vi.fn();
    render(<DragHandle onNudge={onNudge} label="Reorder" className="extra" />);
    const button = screen.getByRole("button", { name: "Reorder" });
    expect(button).toHaveClass("drag-handle", "extra");
    fireEvent.keyDown(button, { key: "ArrowUp" });
    fireEvent.keyDown(button, { key: "ArrowDown" });
    fireEvent.keyDown(button, { key: "Enter" });
    expect(onNudge).toHaveBeenNthCalledWith(1, -1);
    expect(onNudge).toHaveBeenNthCalledWith(2, 1);
    expect(onNudge).toHaveBeenCalledTimes(2);
  });
  });
