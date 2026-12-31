import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SwipeTabs } from "../atoms/SwipeTabs/SwipeTabs";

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
  vi.restoreAllMocks();
  document.querySelectorAll(".mobile-tabbar").forEach((n) => n.remove());
});

describe("SwipeTabs flows", () => {
  it("ignores presses when inactive, inside rails, with tiny moves and taps", () => {
    const onNavigate = vi.fn();
    const inactive = render(<SwipeTabs enabled={false} tabs={["a", "b"]} activeIndex={0} onNavigate={onNavigate} />);
    const inactiveRoot = inactive.container.querySelector(".swipe-tabs") as HTMLElement;
    fireEvent.pointerDown(inactiveRoot, { pointerId: 1, clientX: 200, clientY: 100, button: 0 });
    fireEvent.pointerUp(inactiveRoot, { pointerId: 1, clientX: 100, clientY: 100 });
    expect(onNavigate).not.toHaveBeenCalled();
    inactive.unmount();

    const { container } = render(
      <SwipeTabs enabled tabs={["a", "b"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });

    // A press inside a horizontal rail is left to the rail.
    const rail = document.createElement("div");
    rail.style.overflowX = "auto";
    Object.defineProperty(rail, "scrollWidth", { value: 200, configurable: true });
    Object.defineProperty(rail, "clientWidth", { value: 100, configurable: true });
    rail.scrollLeft = 50;
    root.append(rail);
    fireEvent.pointerDown(rail, { pointerId: 2, clientX: 200, clientY: 100, button: 0 });
    fireEvent.pointerUp(rail, { pointerId: 2, clientX: 100, clientY: 100 });
    expect(onNavigate).not.toHaveBeenCalled();
    rail.remove();

    // A tap does nothing.
    fireEvent.pointerDown(root, { pointerId: 3, clientX: 200, clientY: 100, button: 0 });
    fireEvent.pointerUp(root, { pointerId: 3, clientX: 200, clientY: 100 });
    expect(onNavigate).not.toHaveBeenCalled();

    // A move below the start threshold is ignored.
    fireEvent.pointerDown(root, { pointerId: 4, clientX: 200, clientY: 100, button: 0 });
    fireEvent.pointerMove(root, { pointerId: 4, clientX: 196, clientY: 101 });
    // A mismatched pointerup is ignored while a gesture is tracked.
    fireEvent.pointerUp(root, { pointerId: 9, clientX: 196, clientY: 101 });
    // A vertical turn after the drag starts hands the gesture back.
    fireEvent.pointerMove(root, { pointerId: 4, clientX: 150, clientY: 100 });
    fireEvent.pointerMove(root, { pointerId: 4, clientX: 148, clientY: 180 });
    fireEvent.pointerUp(root, { pointerId: 4, clientX: 148, clientY: 180 });
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("springs back on a short slow drag, paints the tabbar, and handles resize", () => {
    vi.useFakeTimers();
    vi.spyOn(performance, "now").mockReturnValue(10000);
    const onNavigate = vi.fn();
    const bar = document.createElement("div");
    bar.className = "mobile-tabbar";
    document.body.appendChild(bar);
    const { container } = render(
      <SwipeTabs enabled tabs={["a", "b"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    window.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("orientationchange"));

    fireEvent.pointerDown(root, { pointerId: 1, clientX: 250, clientY: 100, button: 0 });
    fireEvent.pointerMove(root, { pointerId: 1, clientX: 220, clientY: 100 });
    expect(bar.style.getPropertyValue("--tabbar-swipe-p")).not.toBe("");
    fireEvent.pointerUp(root, { pointerId: 1, clientX: 220, clientY: 100 });
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("lets a plain click through when no swipe just ended", () => {
    const onNavigate = vi.fn();
    const { container } = render(
      <SwipeTabs enabled tabs={["a", "b"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    root.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
  });
});
