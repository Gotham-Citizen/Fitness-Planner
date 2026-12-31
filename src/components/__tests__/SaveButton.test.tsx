import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SaveButton } from "../atoms/SaveButton/SaveButton";

import "../../utils/i18n";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("atoms", () => {
it("calls onDone after the save animation", () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    render(<SaveButton onDone={onDone} ariaLabel="Save">Save</SaveButton>);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    act(() => vi.advanceTimersByTime(1300));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

it("skips DOM sizing when the button ref is gone", () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const { unmount } = render(<SaveButton onDone={onDone} ariaLabel="Save">Save</SaveButton>);
    const button = screen.getByRole("button", { name: "Save" });
    const key = Object.keys(button).find((name) => name.startsWith("__reactProps$"))!;
    const props = (button as unknown as Record<string, { onClick?: () => void }>)[key];
    unmount();
    act(() => props.onClick?.());
    act(() => vi.advanceTimersByTime(1300));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  });
