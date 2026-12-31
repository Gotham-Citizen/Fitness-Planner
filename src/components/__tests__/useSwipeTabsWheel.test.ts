import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSwipeTabsWheel } from "../atoms/SwipeTabs/useSwipeTabsWheel";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("remaining atom and molecule branches", () => {
it("finishes an empty wheel burst from a vertical scroll", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const cancelSpring = vi.fn();
    const paint = vi.fn();
    const rest = vi.fn();
    renderHook(() => useSwipeTabsWheel({
      rootRef: { current: root },
      gestureRef: { current: null },
      widthRef: { current: 300 },
      wheelActive: true,
      activeIndex: 0,
      tabs: ["a", "b"],
      softPairs: [],
      motionSignRef: { current: 0 },
      stopSpringRef: { current: null },
      cancelSpring,
      measureWidth: vi.fn(() => 300),
      paint,
      rest,
    }));
    const wheel = new Event("wheel", { cancelable: true });
    Object.defineProperties(wheel, {
      deltaX: { value: 0 },
      deltaY: { value: 60 },
      deltaMode: { value: 0 },
    });
    act(() => { root.dispatchEvent(wheel); });
    expect(paint).not.toHaveBeenCalled();
    expect(rest).not.toHaveBeenCalled();
    root.remove();
  });

it("rests a wheel gesture that ends nearly at rest", () => {
    vi.useFakeTimers();
    const root = document.createElement("div");
    document.body.appendChild(root);
    const rest = vi.fn();
    renderHook(() => useSwipeTabsWheel({
      rootRef: { current: root },
      gestureRef: { current: null },
      widthRef: { current: 300 },
      wheelActive: true,
      activeIndex: 0,
      tabs: ["a", "b"],
      softPairs: [],
      motionSignRef: { current: 0 },
      stopSpringRef: { current: null },
      cancelSpring: vi.fn(),
      measureWidth: vi.fn(() => 300),
      paint: vi.fn(),
      rest,
    }));
    const wheel = (dx: number) => {
      const event = new Event("wheel", { cancelable: true });
      Object.defineProperties(event, {
        deltaX: { value: dx },
        deltaY: { value: 0 },
        deltaMode: { value: 0 },
      });
      act(() => { root.dispatchEvent(event); });
    };
    wheel(20);
    wheel(-19.7);
    act(() => { vi.advanceTimersByTime(300); });
    expect(rest).toHaveBeenCalled();
    root.remove();
  });

it("converts line and page wheel delta modes", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const paint = vi.fn();
    renderHook(() => useSwipeTabsWheel({
      rootRef: { current: root },
      gestureRef: { current: null },
      widthRef: { current: 300 },
      wheelActive: true,
      activeIndex: 1,
      tabs: ["a", "b", "c"],
      softPairs: [],
      motionSignRef: { current: 0 },
      stopSpringRef: { current: null },
      cancelSpring: vi.fn(),
      measureWidth: vi.fn(() => 300),
      paint,
      rest: vi.fn(),
    }));
    const wheel = (deltaY: number, deltaMode: number) => {
      const event = new Event("wheel", { cancelable: true });
      Object.defineProperties(event, {
        deltaX: { value: 0 },
        deltaY: { value: deltaY },
        deltaMode: { value: deltaMode },
      });
      act(() => { root.dispatchEvent(event); });
    };
    wheel(60, 1);
    wheel(60, 2);
    expect(paint).not.toHaveBeenCalled();
    root.remove();
  });

it("commits with a zero-delta wheel event after the direction unlocks", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const navigate = vi.fn();
    const base = {
      rootRef: { current: root },
      gestureRef: { current: null },
      widthRef: { current: 100 },
      wheelActive: true,
      tabs: ["a", "b"],
      softPairs: [] as string[][],
      onNavigate: navigate,
      motionSignRef: { current: 0 },
      stopSpringRef: { current: null },
      cancelSpring: vi.fn(),
      measureWidth: vi.fn(() => 100),
      paint: vi.fn(),
      rest: vi.fn(),
    };
    const { rerender } = renderHook(
      (props: { activeIndex: number }) => useSwipeTabsWheel({ ...base, activeIndex: props.activeIndex }),
      { initialProps: { activeIndex: 0 } },
    );
    const wheel = (dx: number) => {
      const event = new Event("wheel", { cancelable: true });
      Object.defineProperties(event, {
        deltaX: { value: dx },
        deltaY: { value: 0 },
        deltaMode: { value: 0 },
      });
      act(() => { root.dispatchEvent(event); });
    };
    wheel(20);
    wheel(20);
    rerender({ activeIndex: 1 });
    wheel(0);
    expect(navigate).toHaveBeenCalledWith("a");
    root.remove();
  });
  });
