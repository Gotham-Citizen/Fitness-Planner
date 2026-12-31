import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSwipeTabsWheel } from "../atoms/SwipeTabs/useSwipeTabsWheel";

import "../../utils/i18n";
import { notifyWheelClaimed } from "../../utils/index";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const wheelEvent = (dx: number, dy = 0, extra: Record<string, unknown> = {}) => {
  const event = new Event("wheel", { cancelable: true });
  Object.defineProperties(event, {
    deltaX: { value: dx },
    deltaY: { value: dy },
    deltaMode: { value: 0 },
    ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, { value: v }])),
  });
  return event;
};

const setup = (overrides: {
  root?: HTMLDivElement;
  softPairs?: string[][];
  onNavigate?: (tab: string) => void;
  gestureRef?: { current: unknown };
} = {}) => {
  const root = overrides.root ?? document.createElement("div");
  if (!root.isConnected) document.body.appendChild(root);
  const rest = vi.fn();
  const paint = vi.fn();
  const onNavigate = overrides.onNavigate ?? vi.fn();
  const gestureRef = (overrides.gestureRef ?? { current: null }) as { current: never };
  const stopSpringRef = { current: null as (() => void) | null };
  const hook = renderHook(() => useSwipeTabsWheel({
    rootRef: { current: root },
    gestureRef,
    widthRef: { current: 300 },
    wheelActive: true,
    activeIndex: 0,
    tabs: ["a", "b", "c"],
    softPairs: overrides.softPairs ?? [],
    onNavigate,
    motionSignRef: { current: 0 },
    stopSpringRef,
    cancelSpring: vi.fn(),
    measureWidth: vi.fn(() => 300),
    paint,
    rest,
  }));
  return { root, rest, paint, onNavigate, hook };
};

describe("useSwipeTabsWheel flows", () => {
  it("ignores pinch and pointer-owned wheels and clears state on claim", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const { rest } = setup({ root });
    act(() => { root.dispatchEvent(wheelEvent(-20, 0, { ctrlKey: true })); });
    expect(rest).not.toHaveBeenCalled();

    const busy = setup({ gestureRef: { current: { id: 1 } } });
    act(() => { busy.root.dispatchEvent(wheelEvent(-20)); });
    expect(busy.paint).not.toHaveBeenCalled();

    act(() => { notifyWheelClaimed(); });
    root.remove();
  });

  it("rests a tiny burst below half a pixel", () => {
    vi.useFakeTimers();
    const { root, rest, paint } = setup();
    act(() => { root.dispatchEvent(wheelEvent(-8)); });
    expect(paint).toHaveBeenCalled();
    act(() => { root.dispatchEvent(wheelEvent(7.8)); });
    act(() => { vi.advanceTimersByTime(200); });
    expect(rest).toHaveBeenCalled();
    root.remove();
  });

  it("treats soft pairs as no-travel and commits them with navigation", () => {
    vi.useFakeTimers();
    const onNavigate = vi.fn();
    const { root, rest } = setup({ softPairs: [["a", "b"]], onNavigate });
    act(() => { root.dispatchEvent(wheelEvent(-8)); });
    expect(rest).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalled();

    act(() => { root.dispatchEvent(wheelEvent(-60)); });
    expect(onNavigate).toHaveBeenCalledWith("b");
    act(() => { vi.advanceTimersByTime(300); });
    root.remove();
  });
});
