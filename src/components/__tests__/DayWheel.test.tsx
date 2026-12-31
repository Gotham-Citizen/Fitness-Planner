import { useState } from "react";

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DayWheel } from "../molecules";

import "../../utils/i18n";

const reducedMatchMedia = () => ({
  matches: true,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(reducedMatchMedia));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("DayWheel", () => {
const days = [0, 1, 2, 3, 4];

it("navigates by keyboard and displays day notes", () => {
    const onChange = vi.fn();
    const Harness = () => {
      const [value, setValue] = useState(1);
      return (
        <DayWheel
          days={days}
          value={value}
          onChange={(day) => { onChange(day); setValue(day); }}
          label="Day"
          className="extra"
          noteForDay={(day) => (day === 1 ? "Workout" : null)}
        />
      );
    };
    const { container } = render(<Harness />);
    const wheel = screen.getByRole("listbox", { name: "Day" });
    expect(wheel).toHaveClass("day-wheel", "extra");
    expect(screen.getAllByRole("option")).toHaveLength(5);
    expect(screen.getByText("Workout")).toBeInTheDocument();
    expect(wheel.getAttribute("aria-activedescendant")).toContain("opt-1");
    fireEvent.keyDown(wheel, { key: "ArrowDown" });
    expect(onChange).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(wheel, { key: "End" });
    expect(onChange).toHaveBeenLastCalledWith(4);
    fireEvent.keyDown(wheel, { key: "ArrowDown" });
    expect(onChange).toHaveBeenLastCalledWith(4);
    fireEvent.keyDown(wheel, { key: "ArrowUp" });
    expect(onChange).toHaveBeenLastCalledWith(3);
    fireEvent.keyDown(wheel, { key: "Home" });
    expect(onChange).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(wheel, { key: "ArrowUp" });
    fireEvent.keyDown(wheel, { key: "Enter" });
    fireEvent.keyDown(wheel, { key: " " });
    expect(container.querySelector(".day-wheel-item.is-active")).toBeInTheDocument();
  });

it("handles disabled state", () => {
    const onChange = vi.fn();
    render(<DayWheel days={days} value={2} onChange={onChange} label="Day" disabled />);
    const wheel = screen.getByRole("listbox", { name: "Day" });
    expect(wheel).toHaveAttribute("aria-disabled", "true");
    expect(wheel).toHaveAttribute("tabindex", "-1");
    fireEvent.keyDown(wheel, { key: "ArrowDown" });
    fireEvent.pointerDown(wheel, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(wheel, { pointerId: 1, clientY: 60 });
    fireEvent.pointerUp(wheel, { pointerId: 1, clientY: 60 });
    expect(onChange).not.toHaveBeenCalled();
  });

it("drags, snaps and taps to select a day", () => {
    const onChange = vi.fn();
    render(<DayWheel days={days} value={1} onChange={onChange} label="Day" />);
    const wheel = screen.getByRole("listbox", { name: "Day" });
    wheel.getBoundingClientRect = () => ({
      top: 0, bottom: 300, left: 0, right: 200, width: 200, height: 300, x: 0, y: 0, toJSON: () => ({}),
    });
    fireEvent.pointerDown(wheel, { pointerId: 1, pointerType: "mouse", button: 2, clientY: 100 });
    fireEvent.pointerDown(wheel, { pointerId: 1, pointerType: "touch", clientY: 100 });
    expect(wheel).toHaveClass("is-dragging");
    fireEvent.pointerMove(wheel, { pointerId: 9, clientY: 80 });
    fireEvent.pointerMove(wheel, { pointerId: 1, clientY: 56 });
    fireEvent.pointerUp(wheel, { pointerId: 9, clientY: 56 });
    fireEvent.pointerUp(wheel, { pointerId: 1, clientY: 56 });
    expect(onChange).toHaveBeenLastCalledWith(2);

    fireEvent.pointerDown(wheel, { pointerId: 2, clientY: 100 });
    fireEvent.pointerMove(wheel, { pointerId: 2, clientY: 102 });
    fireEvent.pointerUp(wheel, { pointerId: 2, clientY: 102 });
    expect(onChange).toHaveBeenLastCalledWith(2);

    fireEvent.pointerDown(wheel, { pointerId: 3, clientY: 100 });
    fireEvent.pointerMove(wheel, { pointerId: 3, clientY: 120 });
    fireEvent.pointerCancel(wheel, { pointerId: 3 });
    expect(wheel).not.toHaveClass("is-dragging");

    fireEvent.pointerDown(wheel, { pointerId: 4, clientY: 100 });
    fireEvent.pointerMove(wheel, { pointerId: 4, clientY: 110 });
    fireEvent(wheel, new Event("lostpointercapture", { bubbles: true }));
    fireEvent.pointerDown(wheel, { pointerId: 5, clientY: 100 });
    fireEvent.pointerUp(wheel, { pointerId: 5, clientY: 100 });
    expect(onChange).toHaveBeenCalled();
  });

it("handles clicks below the item height and clamp edges", () => {
    const onChange = vi.fn();
    const { rerender } = render(<DayWheel days={days} value={1} onChange={onChange} label="Day" />);
    const wheel = screen.getByRole("listbox", { name: "Day" });
    wheel.getBoundingClientRect = () => ({
      top: 0, bottom: 300, left: 0, right: 200, width: 200, height: 300, x: 0, y: 0, toJSON: () => ({}),
    });
    fireEvent.pointerDown(wheel, { pointerId: 6, clientY: 5 });
    fireEvent.pointerUp(wheel, { pointerId: 6, clientY: 5 });
    expect(onChange).toHaveBeenLastCalledWith(0);
    rerender(<DayWheel days={[]} value={0} onChange={onChange} label="Day" />);
    fireEvent.keyDown(wheel, { key: "ArrowDown" });
    expect(screen.queryAllByRole("option")).toHaveLength(0);
  });
  });
