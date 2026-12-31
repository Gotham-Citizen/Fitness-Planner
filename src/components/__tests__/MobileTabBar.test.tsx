import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MobileTabBar } from "../molecules";

import "../../utils/i18n";

vi.mock("../atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
  HoldToDeleteButton: ({
    onConfirm,
    ariaLabel,
    children,
  }: {
    onConfirm?: () => unknown;
    ariaLabel?: string;
    children?: React.ReactNode;
  }) => (
    <button type="button" aria-label={ariaLabel} onClick={() => void onConfirm?.()}>
      {children}
    </button>
  ),
}));

describe("MobileTabBar (part 1)", () => {
const matchMediaMock = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("MobileTabBar remaining drag branches", () => {
it("covers sub-threshold moves, repeated drag moves and unmatched pointer endings", () => {
    const onNavigate = vi.fn();
    render(<MobileTabBar active="home" onNavigate={onNavigate} />);
    const nav = document.querySelector(".mobile-tabbar") as HTMLElement;
    nav.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      width: 500,
      height: 50,
      right: 500,
      bottom: 50,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
    nav.setPointerCapture = vi.fn();
    nav.hasPointerCapture = vi.fn(() => true);
    nav.releasePointerCapture = vi.fn();

    // A release with no drag is ignored.
    fireEvent.pointerUp(nav, { pointerId: 9 });

    fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientX: 50, clientY: 10 });
    // Horizontal travel below the drag start threshold.
    fireEvent.pointerMove(nav, { pointerId: 1, clientX: 52, clientY: 11 });
    expect(onNavigate).not.toHaveBeenCalled();
    // Activate the drag and navigate.
    fireEvent.pointerMove(nav, { pointerId: 1, clientX: 260, clientY: 11 });
    expect(onNavigate).toHaveBeenCalledWith("workouts");
    // Another move in the active drag state.
    fireEvent.pointerMove(nav, { pointerId: 1, clientX: 360, clientY: 11 });
    expect(onNavigate).toHaveBeenLastCalledWith("journal");
    // A pointer-up from a different pointer does not end the drag.
    fireEvent.pointerUp(nav, { pointerId: 2 });
    fireEvent.pointerUp(nav, { pointerId: 1 });
    expect(nav.releasePointerCapture).toHaveBeenCalledWith(1);

    nav.hasPointerCapture = vi.fn(() => false);
    fireEvent.pointerDown(nav, { pointerId: 3, button: 0, clientX: 50, clientY: 10 });
    fireEvent.pointerMove(nav, { pointerId: 3, clientX: 260, clientY: 10 });
    fireEvent.pointerUp(nav, { pointerId: 3 });
    expect(nav.hasPointerCapture).toHaveBeenCalled();
  });
  });
});

describe("MobileTabBar (part 2)", () => {
beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("MobileTabBar", () => {
it("renders tabs, marks the active one and navigates on click", () => {
    const onNavigate = vi.fn();
    render(<MobileTabBar active="home" onNavigate={onNavigate} />);
    const buttons = document.querySelectorAll<HTMLButtonElement>(".tabbar-button");
    expect(buttons).toHaveLength(5);
    expect(buttons[0]).toHaveAttribute("aria-current", "page");
    expect(buttons[1]).toHaveAttribute("tabindex", "-1");
    fireEvent.click(buttons[2]);
    expect(onNavigate).toHaveBeenCalledWith("workouts");
  });

it("moves focus and navigates with arrow, Home and End keys", () => {
    const onNavigate = vi.fn();
    render(<MobileTabBar active="home" onNavigate={onNavigate} />);
    const buttons = document.querySelectorAll<HTMLButtonElement>(".tabbar-button");
    fireEvent.keyDown(buttons[0], { key: "ArrowRight" });
    expect(onNavigate).toHaveBeenLastCalledWith("planner");
    fireEvent.keyDown(buttons[0], { key: "ArrowLeft" });
    expect(onNavigate).toHaveBeenLastCalledWith("balance");
    fireEvent.keyDown(buttons[2], { key: "End" });
    expect(onNavigate).toHaveBeenLastCalledWith("balance");
    fireEvent.keyDown(buttons[2], { key: "Home" });
    expect(onNavigate).toHaveBeenLastCalledWith("home");
    fireEvent.keyDown(buttons[2], { key: "x" });
    expect(onNavigate).toHaveBeenCalledTimes(4);
  });

it("navigates while dragging across the bar and ignores vertical drags", () => {
    const onNavigate = vi.fn();
    render(<MobileTabBar active="home" onNavigate={onNavigate} />);
    const nav = document.querySelector(".mobile-tabbar") as HTMLElement;
    nav.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      width: 500,
      height: 50,
      right: 500,
      bottom: 50,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
    nav.setPointerCapture = vi.fn();
    nav.hasPointerCapture = vi.fn(() => true);
    nav.releasePointerCapture = vi.fn();

    fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientX: 50, clientY: 10 });
    fireEvent.pointerMove(nav, { pointerId: 1, clientX: 250, clientY: 12 });
    expect(onNavigate).toHaveBeenCalledWith("workouts");
    fireEvent.pointerUp(nav, { pointerId: 1, clientX: 250, clientY: 12 });
    expect(nav.releasePointerCapture).toHaveBeenCalledWith(1);

    onNavigate.mockClear();
    fireEvent.pointerDown(nav, { pointerId: 2, button: 0, clientX: 50, clientY: 10 });
    fireEvent.pointerMove(nav, { pointerId: 2, clientX: 52, clientY: 80 });
    fireEvent.pointerMove(nav, { pointerId: 2, clientX: 250, clientY: 80 });
    expect(onNavigate).not.toHaveBeenCalled();
    fireEvent.pointerDown(nav, { pointerId: 3, button: 2, clientX: 50, clientY: 10 });
    fireEvent.pointerMove(nav, { pointerId: 3, clientX: 250, clientY: 10 });
    expect(onNavigate).not.toHaveBeenCalled();
  });

it("ignores drag when the bar has no width", () => {
    const onNavigate = vi.fn();
    render(<MobileTabBar active="other" onNavigate={onNavigate} />);
    const nav = document.querySelector(".mobile-tabbar") as HTMLElement;
    nav.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientX: 50, clientY: 10 });
    fireEvent.pointerMove(nav, { pointerId: 1, clientX: 200, clientY: 10 });
    expect(onNavigate).not.toHaveBeenCalled();
    expect(document.querySelector(".tabbar-button.is-active")).toBeNull();
  });
  });
});
