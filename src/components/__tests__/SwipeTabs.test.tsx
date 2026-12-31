import { act, fireEvent, render } from "@testing-library/react";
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

const wheelEvent = (deltaX: number, deltaY: number) =>
  new WheelEvent("wheel", { deltaX, deltaY, bubbles: true, cancelable: true });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("SwipeTabs", () => {
it("navigates by pointer drag and swallows the trailing click", () => {
    const onNavigate = vi.fn();
    const { container } = render(
      <SwipeTabs enabled tabs={["one", "two", "three"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    fireEvent.pointerDown(root, { pointerId: 1, clientX: 250, clientY: 100, button: 0 });
    fireEvent.pointerMove(root, { pointerId: 1, clientX: 100, clientY: 102 });
    fireEvent.pointerUp(root, { pointerId: 1, clientX: 100, clientY: 102 });
    expect(onNavigate).toHaveBeenCalledWith("two");

    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    root.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
  });

it("ignores vertical scrolls, edge presses and cancels short drags", () => {
    const onNavigate = vi.fn();
    const { container, rerender } = render(
      <SwipeTabs enabled backEdge tabs={["one", "two"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    fireEvent.pointerDown(root, { pointerId: 1, clientX: 10, clientY: 100, button: 0 });
    fireEvent.pointerMove(root, { pointerId: 1, clientX: 200, clientY: 100 });
    fireEvent.pointerUp(root, { pointerId: 1, clientX: 200, clientY: 100 });
    expect(onNavigate).not.toHaveBeenCalled();

    fireEvent.pointerDown(root, { pointerId: 2, clientX: 200, clientY: 100, button: 0 });
    fireEvent.pointerMove(root, { pointerId: 2, clientX: 195, clientY: 140 });
    fireEvent.pointerMove(root, { pointerId: 2, clientX: 150, clientY: 102 });
    fireEvent.pointerUp(root, { pointerId: 2, clientX: 150, clientY: 102 });
    expect(onNavigate).not.toHaveBeenCalled();

    fireEvent.pointerDown(root, { pointerId: 3, clientX: 200, clientY: 100, button: 1 });
    fireEvent.pointerUp(root, { pointerId: 3, clientX: 50, clientY: 100 });
    expect(onNavigate).not.toHaveBeenCalled();

    rerender(
      <SwipeTabs enabled tabs={["one", "two"]} activeIndex={0} softPairs={[["one", "two"]]} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    fireEvent.pointerDown(root, { pointerId: 4, clientX: 250, clientY: 100, button: 0 });
    fireEvent.pointerMove(root, { pointerId: 4, clientX: 50, clientY: 100 });
    fireEvent.pointerUp(root, { pointerId: 4, clientX: 50, clientY: 100 });
    expect(onNavigate).toHaveBeenCalledWith("two");
  });

it("navigates on horizontal wheel bursts", () => {
    vi.useFakeTimers();
    const onNavigate = vi.fn();
    const { container, rerender } = render(
      <SwipeTabs enabled tabs={["one", "two", "three"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    root.dispatchEvent(new WheelEvent("wheel", { deltaX: -4, deltaY: 0, bubbles: true, cancelable: true }));
    root.dispatchEvent(new WheelEvent("wheel", { deltaX: -120, deltaY: 0, bubbles: true, cancelable: true }));
    expect(onNavigate).toHaveBeenCalledWith("two");
    act(() => vi.advanceTimersByTime(300));

    rerender(
      <SwipeTabs enabled tabs={["one", "two", "three"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    root.dispatchEvent(new WheelEvent("wheel", { deltaX: -20, deltaY: 0, bubbles: true, cancelable: true }));
    act(() => vi.advanceTimersByTime(120));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    root.dispatchEvent(new WheelEvent("wheel", { deltaX: 0, deltaY: 50, bubbles: true, cancelable: true }));
    act(() => vi.advanceTimersByTime(300));
  });

it("keeps vertical scrolls with sideways jitter vertical", () => {
    const onNavigate = vi.fn();
    const { container } = render(
      <SwipeTabs enabled tabs={["one", "two", "three"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    for (let i = 0; i < 12; i += 1) {
      // Never preventDefault: the browser must still perform the vertical scroll.
      expect(root.dispatchEvent(wheelEvent(i % 2 ? -2 : 2, 25))).toBe(true);
    }
    expect(onNavigate).not.toHaveBeenCalled();
  });

it("hands the gesture back when a horizontal burst turns vertical", () => {
    vi.useFakeTimers();
    const onNavigate = vi.fn();
    const { container } = render(
      <SwipeTabs enabled tabs={["one", "two", "three"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    expect(root.dispatchEvent(wheelEvent(-8, 0))).toBe(false);
    expect(root.dispatchEvent(wheelEvent(-2, 40))).toBe(true);
    expect(root.dispatchEvent(wheelEvent(-40, 0))).toBe(false);
    expect(onNavigate).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(300));
  });

it("commits slow swipes across wide event gaps and fast short flicks", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onNavigate = vi.fn();
    const { container, rerender } = render(
      <SwipeTabs enabled tabs={["one", "two", "three"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    for (const step of [-4, -10, -20, -30, -40]) {
      now += 120;
      root.dispatchEvent(wheelEvent(step, 2));
    }
    expect(onNavigate).toHaveBeenCalledWith("two");
    act(() => vi.advanceTimersByTime(400));

    now += 400;
    // Render the second tab so the next burst can step on to the third.
    rerender(
      <SwipeTabs enabled tabs={["one", "two", "three"]} activeIndex={1} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    root.dispatchEvent(wheelEvent(-8, 0));
    now += 10;
    root.dispatchEvent(wheelEvent(-10, 0));
    now += 10;
    root.dispatchEvent(wheelEvent(-12, 0));
    expect(onNavigate).toHaveBeenCalledTimes(2);
    expect(onNavigate).toHaveBeenLastCalledWith("three");
    act(() => vi.advanceTimersByTime(400));
  });

it("hands wheel gestures over when an inner horizontal rail is at its edge", () => {
    vi.useFakeTimers();
    const onNavigate = vi.fn();
    const { container } = render(
      <SwipeTabs enabled tabs={["one", "two"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    const rail = document.createElement("div");
    rail.style.overflowX = "auto";
    Object.defineProperty(rail, "scrollWidth", { value: 200, configurable: true });
    Object.defineProperty(rail, "clientWidth", { value: 100, configurable: true });
    root.append(rail);

    rail.scrollLeft = 50;
    rail.dispatchEvent(wheelEvent(-60, 0));
    expect(onNavigate).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(300));

    // At the left edge the rail cannot pan left, so the page turn owns it.
    rail.scrollLeft = 0;
    rail.dispatchEvent(wheelEvent(-60, 0));
    expect(onNavigate).toHaveBeenCalledWith("two");
    act(() => vi.advanceTimersByTime(300));
  });

it("turns only one tab per slide even when the stream ramps up or lasts long", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onNavigate = vi.fn();
    const renderTabs = (activeIndex: number) => (
      <SwipeTabs enabled tabs={["one", "two", "three", "four"]} activeIndex={activeIndex} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>
    );
    const { container, rerender } = render(renderTabs(0));
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    const step = (dx: number, gap = 16) => {
      now += gap;
      root.dispatchEvent(wheelEvent(dx, 0));
    };

    // An early flick commit followed by a fast ramp-up, brief mid-slide hitches
    // and a long inertia tail is still one physical slide: only one page turn.
    step(-8);
    step(-10);
    expect(onNavigate).toHaveBeenCalledWith("two");
    for (const dx of [-20, -30, -40, -50, -60, -45, -30, -20, -14, -10, -7, -5, -4, -3, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2]) step(dx);
    for (const [dx, gap] of [[-30, 60], [-40, 16], [-50, 50], [-20, 60], [-40, 16]] as const) step(dx, gap);
    expect(onNavigate).toHaveBeenCalledTimes(1);

    // A quiet gap (fingers lifted) marks the next deliberate swipe.
    now += 260;
    rerender(renderTabs(1));
    step(-2);
    step(-8);
    step(-20);
    step(-30);
    expect(onNavigate).toHaveBeenCalledTimes(2);
    expect(onNavigate).toHaveBeenLastCalledWith("three");
    act(() => vi.advanceTimersByTime(400));
  });

it("does not turn a second tab when vertical jitter interrupts the same slide", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onNavigate = vi.fn();
    const { container } = render(
      <SwipeTabs enabled tabs={["one", "two", "three"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    const step = (dx: number) => {
      now += 16;
      root.dispatchEvent(wheelEvent(dx, 0));
    };

    step(-20);
    step(-30);
    expect(onNavigate).toHaveBeenCalledWith("two");
    // A vertical scroll passes through, without releasing the tail of this slide.
    expect(root.dispatchEvent(wheelEvent(0, 40))).toBe(true);
    for (const dx of [-40, -30, -20, -10, -5]) step(dx);
    expect(onNavigate).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(400));
  });

it("re-arms for the opposite direction on a sustained reversal right after a commit", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onNavigate = vi.fn();
    const renderTabs = (activeIndex: number) => (
      <SwipeTabs enabled tabs={["one", "two", "three"]} activeIndex={activeIndex} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>
    );
    const { container, rerender } = render(renderTabs(0));
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    const step = (dx: number) => {
      now += 16;
      root.dispatchEvent(wheelEvent(dx, 0));
    };

    step(-20);
    step(-30);
    expect(onNavigate).toHaveBeenCalledWith("two");
    step(-18);
    rerender(renderTabs(1));
    step(-2);
    step(10);
    step(30);
    step(30);
    expect(onNavigate).toHaveBeenCalledTimes(2);
    expect(onNavigate).toHaveBeenLastCalledWith("one");
    act(() => vi.advanceTimersByTime(400));
  });

it("hears a quick same-direction swipe after trickling inertia and a brief pause", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onNavigate = vi.fn();
    const renderTabs = (activeIndex: number) => (
      <SwipeTabs enabled tabs={["one", "two", "three", "four"]} activeIndex={activeIndex} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>
    );
    const { container, rerender } = render(renderTabs(0));
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    const step = (dx: number, gap = 16) => {
      now += gap;
      root.dispatchEvent(wheelEvent(dx, 0));
    };

    step(-20);
    step(-30);
    expect(onNavigate).toHaveBeenCalledWith("two");
    // Inertia arrives in small, unevenly spaced events — none long enough to
    // finish the lock on its own.
    for (const [dx, gap] of [[-12, 24], [-5, 40], [-2, 50]] as const) step(dx, gap);
    expect(onNavigate).toHaveBeenCalledTimes(1);

    // A quiet lift followed by another left swipe must turn the next page.
    now += 260;
    rerender(renderTabs(1));
    step(-2);
    step(-10);
    expect(onNavigate).toHaveBeenCalledTimes(2);
    expect(onNavigate).toHaveBeenLastCalledWith("three");
    act(() => vi.advanceTimersByTime(400));
  });

it("claims a diagonal horizontal swipe with modest vertical drift", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onNavigate = vi.fn();
    const { container } = render(
      <SwipeTabs enabled tabs={["one", "two"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    for (let i = 0; i < 5; i += 1) {
      now += 16;
      root.dispatchEvent(wheelEvent(-20, 15));
    }
    expect(onNavigate).toHaveBeenCalledWith("two");
    act(() => vi.advanceTimersByTime(400));
  });

it("responds to an immediate opposite swipe after hitting an edge", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onNavigate = vi.fn();
    const { container } = render(
      <SwipeTabs enabled tabs={["one", "two", "three"]} activeIndex={2} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    const step = (dx: number) => {
      now += 16;
      root.dispatchEvent(wheelEvent(dx, 0));
    };

    for (let i = 0; i < 8; i += 1) step(-30);
    expect(onNavigate).not.toHaveBeenCalled();
    step(8);
    step(20);
    step(20);
    expect(onNavigate).toHaveBeenCalledWith("two");
    act(() => vi.advanceTimersByTime(400));
  });

it("turns one tab for a long slide with an uneven decaying inertia tail", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onNavigate = vi.fn();
    const renderTabs = (activeIndex: number) => (
      <SwipeTabs enabled tabs={["home", "planner", "workouts"]} activeIndex={activeIndex} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>
    );
    const { container, rerender } = render(renderTabs(0));
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 1440, configurable: true });
    const step = (dx: number, gap = 16) => {
      now += gap;
      root.dispatchEvent(wheelEvent(dx, 0));
    };

    // One physical two-finger slide: ramp-up, then a long inertia tail with
    // irregular hitches — total travel is enough for three page turns.
    step(-2);
    step(-6);
    step(-14);
    expect(onNavigate).toHaveBeenCalledWith("planner");
    rerender(renderTabs(1));
    for (const [dx, gap] of [
      [-25, 16], [-40, 16], [-55, 16], [-60, 32], [-50, 16], [-40, 80],
      [-30, 16], [-24, 50], [-18, 120], [-12, 16], [-9, 95], [-6, 16],
      [-4, 140], [-3, 16], [-2, 150], [-1, 16],
    ] as const) step(dx, gap);
    expect(onNavigate).toHaveBeenCalledTimes(1);

    // A fresh deliberate slide after a real quiet lift turns the next tab.
    now += 260;
    step(-2);
    step(-8);
    step(-20);
    expect(onNavigate).toHaveBeenCalledTimes(2);
    expect(onNavigate).toHaveBeenLastCalledWith("workouts");
    act(() => vi.advanceTimersByTime(400));
  });

it("turns consecutive pages when a new slide ramps out of the previous inertia", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onNavigate = vi.fn();
    const renderTabs = (activeIndex: number) => (
      <SwipeTabs enabled tabs={["home", "planner", "workouts", "journal"]} activeIndex={activeIndex} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>
    );
    const { container, rerender } = render(renderTabs(0));
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 1440, configurable: true });
    const step = (dx: number, gap = 16) => {
      now += gap;
      root.dispatchEvent(wheelEvent(dx, 0));
    };

    // Slide 1 commits to planner, then decays into an inertia tail.
    step(-2);
    step(-6);
    step(-14);
    expect(onNavigate).toHaveBeenCalledWith("planner");
    rerender(renderTabs(1));
    for (const dx of [-25, -40, -30, -18, -10, -5, -2]) step(dx);
    expect(onNavigate).toHaveBeenCalledTimes(1);

    // Slide 2 ramps up while that tail is still alive — no quiet gap at all.
    step(-2);
    step(-8);
    step(-20);
    step(-35);
    expect(onNavigate).toHaveBeenCalledTimes(2);
    expect(onNavigate).toHaveBeenLastCalledWith("workouts");
    rerender(renderTabs(2));
    for (const dx of [-35, -25, -15, -8, -3, -1]) step(dx);
    expect(onNavigate).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(400));
  });

it("falls back to one pixel width and follows a right drag at the first tab", () => {
    vi.stubGlobal("innerWidth", 0);
    const onNavigate = vi.fn();
    const { container } = render(
      <SwipeTabs enabled tabs={["one", "two"]} activeIndex={0} onNavigate={onNavigate}>
        <p>Panel</p>
      </SwipeTabs>,
    );
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    vi.spyOn(performance, "now").mockReturnValue(1000);
    fireEvent.pointerDown(root, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
    fireEvent.pointerMove(root, { pointerId: 1, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(root, { pointerId: 1, clientX: 300, clientY: 100 });
    fireEvent.pointerUp(root, { pointerId: 1, clientX: 300, clientY: 100 });
    expect(onNavigate).not.toHaveBeenCalled();
  });

it("reuses a connected tab bar, resolves a fast drag back to the start and handles soft steps", () => {
    vi.useFakeTimers();
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const bar = document.createElement("div");
    bar.className = "mobile-tabbar";
    document.body.appendChild(bar);
    try {
      const onNavigate = vi.fn();
      const { container, rerender } = render(
        <SwipeTabs enabled tabs={["one", "two"]} activeIndex={0} onNavigate={onNavigate}>
          <p>Panel</p>
        </SwipeTabs>,
      );
      const root = container.querySelector(".swipe-tabs") as HTMLElement;
      Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
      fireEvent.pointerDown(root, { pointerId: 1, clientX: 200, clientY: 100, button: 0 });
      now = 1010;
      fireEvent.pointerMove(root, { pointerId: 1, clientX: 150, clientY: 100 });
      now = 1020;
      fireEvent.pointerMove(root, { pointerId: 1, clientX: 200, clientY: 100 });
      now = 1030;
      fireEvent.pointerUp(root, { pointerId: 1, clientX: 200, clientY: 100 });
      expect(onNavigate).not.toHaveBeenCalled();

      rerender(
        <SwipeTabs enabled tabs={["one", "two"]} activeIndex={0} softPairs={[["one", "two"]]} onNavigate={onNavigate}>
          <p>Panel</p>
        </SwipeTabs>,
      );
      now = 1100;
      fireEvent.pointerDown(root, { pointerId: 2, clientX: 200, clientY: 100, button: 0 });
      fireEvent.pointerMove(root, { pointerId: 2, clientX: 185, clientY: 100 });
      fireEvent.pointerUp(root, { pointerId: 2, clientX: 185, clientY: 100 });
      expect(onNavigate).not.toHaveBeenCalled();

      now = 1200;
      fireEvent.pointerDown(root, { pointerId: 3, clientX: 250, clientY: 100, button: 0 });
      fireEvent.pointerMove(root, { pointerId: 3, clientX: 50, clientY: 100 });
      fireEvent.pointerUp(root, { pointerId: 3, clientX: 50, clientY: 100 });
      expect(onNavigate).toHaveBeenCalledWith("two");
    } finally {
      bar.remove();
    }
  });
  });
