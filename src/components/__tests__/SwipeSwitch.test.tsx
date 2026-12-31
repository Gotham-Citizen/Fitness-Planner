import { useState } from "react";

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SwipeSwitch } from "../atoms/SwipeSwitch/SwipeSwitch";
import { SwipeTabs } from "../atoms/SwipeTabs/SwipeTabs";

import "../../utils/i18n";
import { clearWheelPageCommit, notifyWheelPageCommitted } from "../../utils/swipeMotion";

describe("SwipeSwitch (part 1)", () => {
const matchMedia = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => matchMedia(true)));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type SwitchProps = {
  enabled?: boolean;
  index?: number;
  count?: number;
  claim?: "tabs" | "panel";
};

const renderSwitch = (props: SwitchProps = {}) => {
  const onCommit = vi.fn();
  const view = render(
    <SwipeSwitch enabled index={1} count={3} onCommit={onCommit} {...props}>
      <div data-swipe-group="tabs">
        <button type="button">One</button>
      </div>
      <div className="panel">Panel</div>
    </SwipeSwitch>,
  );
  const root = view.container.querySelector(".swipe-switch") as HTMLElement;
  const strip = view.container.querySelector("[data-swipe-group]") as HTMLElement;
  const panel = view.container.querySelector(".panel") as HTMLElement;
  Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
  root.setPointerCapture = vi.fn();
  return { ...view, onCommit, root, strip, panel };
};

const down = (el: Element, x: number, y: number, extra: Record<string, unknown> = {}) =>
  fireEvent.pointerDown(el, { button: 0, pointerId: 1, clientX: x, clientY: y, ...extra });

const move = (el: Element, x: number, y: number, extra: Record<string, unknown> = {}) =>
  fireEvent.pointerMove(el, { pointerId: 1, clientX: x, clientY: y, ...extra });

const up = (el: Element, x: number, y: number, extra: Record<string, unknown> = {}) =>
  fireEvent.pointerUp(el, { pointerId: 1, clientX: x, clientY: y, ...extra });

describe("SwipeSwitch pointer gestures", () => {
  it("commits a drag past the threshold and a short fast flick", () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const { root, strip, onCommit } = renderSwitch({ index: 1, count: 3 });

    down(strip, 200, 100, { pointerId: 7 });
    now = 16;
    move(strip, 150, 102, { pointerId: 7 });
    expect(root.setPointerCapture).toHaveBeenCalledWith(7);
    expect(onCommit).not.toHaveBeenCalled();
    // A move or release for another pointer does not touch this gesture.
    move(strip, 20, 100, { pointerId: 9 });
    up(strip, 20, 100, { pointerId: 9 });
    up(strip, 150, 102, { pointerId: 7 });
    expect(onCommit).toHaveBeenCalledWith(2);
    expect(onCommit).toHaveBeenCalledTimes(1);

    // -20px is below the 42px distance threshold, but 2px/ms is a flick.
    now = 32;
    down(strip, 200, 100, { pointerId: 1 });
    now = 42;
    move(strip, 180, 100, { pointerId: 1 });
    fireEvent.pointerCancel(strip, { pointerId: 1, clientX: 180, clientY: 100 });
    expect(onCommit).toHaveBeenCalledTimes(2);
    expect(onCommit).toHaveBeenLastCalledWith(2);
  });

  it("handles release in the same millisecond and still commits by distance", () => {
    const now = 10;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const { strip, onCommit } = renderSwitch({ index: 1, count: 3 });

    down(strip, 200, 100);
    move(strip, 145, 100);
    up(strip, 145, 100);
    expect(onCommit).toHaveBeenCalledWith(2);
  });

  it("keeps tracking when pointer capture is not available", () => {
    const { root, strip, onCommit } = renderSwitch({ index: 1, count: 3 });
    root.setPointerCapture = vi.fn(() => {
      throw new Error("capture failed");
    });

    down(strip, 200, 100);
    move(strip, 150, 100);
    up(strip, 150, 100);
    expect(onCommit).toHaveBeenCalledWith(2);
  });

  it("ignores an unclaimed quick reversal when the flick direction disagrees", () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const { strip, onCommit } = renderSwitch({ index: 1, count: 3 });

    down(strip, 200, 100);
    now = 16;
    move(strip, 230, 100);
    now = 17;
    move(strip, 220, 100);
    up(strip, 220, 100);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("ignores inactive switches, non-primary buttons, panels and horizontal scrollers", () => {
    const disabled = renderSwitch({ enabled: false });
    down(disabled.strip, 200, 100);
    move(disabled.strip, 150, 100);
    up(disabled.strip, 150, 100);
    expect(disabled.onCommit).not.toHaveBeenCalled();
    expect(disabled.root.setPointerCapture).not.toHaveBeenCalled();

    const negative = renderSwitch({ index: -1 });
    down(negative.strip, 200, 100);
    move(negative.strip, 150, 100);
    up(negative.strip, 150, 100);
    expect(negative.onCommit).not.toHaveBeenCalled();

    const { strip, panel, onCommit } = renderSwitch({ index: 1, count: 3 });
    down(strip, 200, 100, { button: 2 });
    move(strip, 150, 100);
    up(strip, 150, 100);
    expect(onCommit).not.toHaveBeenCalled();

    // Default claim="tabs" does not own the panel.
    down(panel, 200, 100);
    move(panel, 150, 100);
    up(panel, 150, 100);
    expect(onCommit).not.toHaveBeenCalled();

    // A horizontal scroller inside the strip is left to the page.
    const rail = document.createElement("div");
    rail.style.overflowX = "auto";
    Object.defineProperty(rail, "clientWidth", { value: 100 });
    Object.defineProperty(rail, "scrollWidth", { value: 300 });
    const item = document.createElement("button");
    item.type = "button";
    rail.append(item);
    strip.append(rail);
    down(item, 200, 100);
    move(item, 150, 100);
    up(item, 150, 100);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("claims the panel when claim='panel'", () => {
    const { panel, onCommit } = renderSwitch({ index: 1, count: 3, claim: "panel" });
    down(panel, 200, 100);
    move(panel, 150, 100);
    up(panel, 150, 100);
    expect(onCommit).toHaveBeenCalledWith(2);
  });

  it("cancels vertical drags before and after claiming", () => {
    const { strip, onCommit } = renderSwitch({ index: 1, count: 3 });

    // Vertical drag before the gesture is claimed.
    down(strip, 200, 100);
    move(strip, 190, 140);
    up(strip, 190, 140);
    expect(onCommit).not.toHaveBeenCalled();

    // Tiny horizontal movement is not enough to claim.
    down(strip, 200, 100);
    move(strip, 195, 100);
    up(strip, 195, 100);
    expect(onCommit).not.toHaveBeenCalled();

    // A claimed drag is cancelled when the finger moves far vertically.
    down(strip, 200, 100);
    move(strip, 150, 100);
    move(strip, 160, 200);
    up(strip, 160, 200);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("drops edge drags with no step so the page pager owns them", () => {
    const first = renderSwitch({ index: 0, count: 3 });
    down(first.strip, 200, 100);
    move(first.strip, 250, 100);
    up(first.strip, 250, 100);
    expect(first.onCommit).not.toHaveBeenCalled();
    expect(first.root.setPointerCapture).not.toHaveBeenCalled();

    const last = renderSwitch({ index: 2, count: 3 });
    down(last.strip, 200, 100);
    move(last.strip, 150, 100);
    up(last.strip, 150, 100);
    expect(last.onCommit).not.toHaveBeenCalled();
    expect(last.root.setPointerCapture).not.toHaveBeenCalled();
  });

  it("falls back to the window width and then to one pixel", () => {
    const windowWidth = renderSwitch({ index: 1, count: 3 });
    Object.defineProperty(windowWidth.root, "clientWidth", { value: 0, configurable: true });
    vi.stubGlobal("innerWidth", 500);
    down(windowWidth.strip, 200, 100);
    move(windowWidth.strip, 140, 100);
    up(windowWidth.strip, 140, 100);
    expect(windowWidth.onCommit).toHaveBeenCalledWith(2);

    const fallback = renderSwitch({ index: 1, count: 3 });
    Object.defineProperty(fallback.root, "clientWidth", { value: 0, configurable: true });
    vi.stubGlobal("innerWidth", 0);
    down(fallback.strip, 200, 100);
    move(fallback.strip, 190, 100);
    up(fallback.strip, 190, 100);
    expect(fallback.onCommit).toHaveBeenCalledWith(2);
  });

  it("does nothing for stray pointer events without a live gesture", () => {
    const { root, strip, onCommit } = renderSwitch({ index: 1, count: 3 });
    move(root, 150, 100);
    up(root, 150, 100);

    down(strip, 200, 100);
    up(strip, 200, 100);
    expect(onCommit).not.toHaveBeenCalled();

    // Startup only happens at the phone breakpoint.
    vi.stubGlobal("matchMedia", vi.fn(() => matchMedia(false)));
    const desktop = renderSwitch({ index: 1, count: 3 });
    down(desktop.strip, 200, 100);
    move(desktop.strip, 150, 100);
    up(desktop.strip, 150, 100);
    expect(desktop.onCommit).not.toHaveBeenCalled();

    act(() => {
      expect(onCommit).not.toHaveBeenCalled();
    });
  });
});
});

describe("SwipeSwitch (part 2)", () => {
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

describe("SwipeSwitch", () => {
it("steps on trackpad swipes over its tab strip without stealing vertical scrolls", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onCommit = vi.fn();
    const { container } = render(
      <SwipeSwitch enabled index={0} count={3} onCommit={onCommit}>
        <div data-swipe-group="true">Tabs</div>
      </SwipeSwitch>,
    );
    const root = container.querySelector(".swipe-switch") as HTMLElement;
    const strip = container.querySelector("[data-swipe-group]") as HTMLElement;

    for (let i = 0; i < 10; i += 1) {
      now += 16;
      expect(strip.dispatchEvent(wheelEvent(i % 2 ? -2 : 2, 24))).toBe(true);
    }
    expect(onCommit).not.toHaveBeenCalled();

    now += 400;
    strip.dispatchEvent(wheelEvent(-8, 0));
    now += 16;
    strip.dispatchEvent(wheelEvent(-10, 0));
    now += 16;
    strip.dispatchEvent(wheelEvent(-12, 0));
    expect(onCommit).toHaveBeenCalledWith(1);
    act(() => vi.advanceTimersByTime(400));

    // A burst over the panel (outside the tab strip) belongs to the page pager.
    root.dispatchEvent(wheelEvent(-60, 0));
    expect(onCommit).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(400));
  });

it("releases vertical momentum after an outer page commit", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onCommit = vi.fn();
    const { container } = render(
      <SwipeSwitch enabled index={0} count={3} onCommit={onCommit}>
        <div data-swipe-group="true">Tabs</div>
      </SwipeSwitch>,
    );
    const strip = container.querySelector("[data-swipe-group]") as HTMLElement;
    notifyWheelPageCommitted({
      at: 0,
      lastEventAt: 0,
      direction: -1,
      reverseDx: 0,
      peakAbsDx: 60,
      lastAbsDx: 60,
      decaying: true,
      rampSteps: 0,
    });
    now = 16;
    strip.dispatchEvent(wheelEvent(0, 40));
    expect(onCommit).not.toHaveBeenCalled();
    clearWheelPageCommit();
    act(() => vi.advanceTimersByTime(400));
  });

it("steps again on a fresh swipe after the previous step's inertia", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onCommit = vi.fn();
    const renderGroup = (index: number) => (
      <SwipeSwitch enabled index={index} count={4} onCommit={onCommit}>
        <div data-swipe-group="true">Tabs</div>
      </SwipeSwitch>
    );
    const { container, rerender } = render(renderGroup(0));
    const strip = container.querySelector("[data-swipe-group]") as HTMLElement;
    const step = (dx: number) => {
      now += 16;
      strip.dispatchEvent(wheelEvent(dx, 0));
    };

    step(-20);
    step(-30);
    expect(onCommit).toHaveBeenCalledWith(1);
    for (const dx of [-24, -18, -13, -9, -6]) step(dx);
    expect(onCommit).toHaveBeenCalledTimes(1);

    now += 260;
    rerender(renderGroup(1));
    step(-2);
    step(-8);
    step(-20);
    step(-30);
    expect(onCommit).toHaveBeenCalledTimes(2);
    expect(onCommit).toHaveBeenLastCalledWith(2);
    act(() => vi.advanceTimersByTime(400));
  });

it("steps a .seg group once per repeated trackpad slide without turning the outer page", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onCommit = vi.fn();
    const onNavigate = vi.fn();
    const renderNested = (index: number) => (
      <SwipeTabs enabled tabs={["one", "two"]} activeIndex={0} onNavigate={onNavigate}>
        <SwipeSwitch enabled index={index} count={5} onCommit={onCommit}>
          <div className="seg" data-swipe-group="">
            <button type="button" data-swipe-label="">Mode</button>
          </div>
        </SwipeSwitch>
      </SwipeTabs>
    );
    const { container, rerender } = render(renderNested(0));
    const seg = container.querySelector(".seg") as HTMLElement;
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 300, configurable: true });
    const step = (dx: number, gap = 16) => {
      now += gap;
      seg.dispatchEvent(wheelEvent(dx, 0));
    };
    const leftSlide = () => {
      step(-2);
      step(-8);
      step(-16);
      step(-12, 20);
      step(-8, 28);
      step(-5, 36);
      step(-3, 44);
      step(-2, 55);
      step(-1, 65);
    };

    for (let i = 0; i < 3; i += 1) {
      leftSlide();
      expect(onCommit).toHaveBeenCalledTimes(i + 1);
      expect(onCommit).toHaveBeenLastCalledWith(i + 1);
      // Fingers lift before the next slide.
      now += 260;
      rerender(renderNested(i + 1));
    }
    expect(onNavigate).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(400));
  });

it("keeps one .seg step when inertia ramps up and vertical scrolling interrupts it", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onCommit = vi.fn();
    const onNavigate = vi.fn();
    const { container } = render(
      <SwipeTabs enabled tabs={["one", "two"]} activeIndex={0} onNavigate={onNavigate}>
        <SwipeSwitch enabled index={0} count={5} onCommit={onCommit}>
          <div className="seg" data-swipe-group="">
            <button type="button" data-swipe-label="">Mode</button>
          </div>
        </SwipeSwitch>
      </SwipeTabs>,
    );
    const seg = container.querySelector(".seg") as HTMLElement;
    const step = (dx: number, gap = 16) => {
      now += gap;
      seg.dispatchEvent(wheelEvent(dx, 0));
    };

    step(-2);
    step(-8);
    step(-16);
    expect(onCommit).toHaveBeenCalledWith(1);
    for (const [dx, gap] of [[-20, 16], [-30, 16], [-40, 16], [-50, 16], [-60, 16], [-45, 50], [-30, 60], [-20, 16]] as const) {
      step(dx, gap);
    }
    // Vertical scroll passes through without releasing this slide's tail.
    now += 16;
    expect(seg.dispatchEvent(wheelEvent(0, 40))).toBe(true);
    for (const dx of [-40, -30, -20, -10]) step(dx);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(400));
  });

it("commits a short deliberate .seg slide and hands an edge slide to the outer pager", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onCommit = vi.fn();
    const onNavigate = vi.fn();
    const renderNested = (index: number) => (
      <SwipeTabs enabled tabs={["one", "two"]} activeIndex={1} onNavigate={onNavigate}>
        <SwipeSwitch enabled index={index} count={5} onCommit={onCommit}>
          <div className="seg" data-swipe-group="">
            <button type="button" data-swipe-label="">Mode</button>
          </div>
        </SwipeSwitch>
      </SwipeTabs>
    );
    const { container, rerender } = render(renderNested(0));
    const seg = container.querySelector(".seg") as HTMLElement;
    const step = (dx: number, gap = 80) => {
      now += gap;
      seg.dispatchEvent(wheelEvent(dx, 0));
    };

    // Slow, short left slide: no flick, just over the 36px commit distance.
    step(-10);
    step(-12);
    step(-12);
    expect(onCommit).not.toHaveBeenCalled();
    step(-4);
    expect(onCommit).toHaveBeenLastCalledWith(1);
    expect(onNavigate).not.toHaveBeenCalled();

    // Right at the first .seg item has no step, so the outer page takes it.
    now += 260;
    rerender(renderNested(0));
    step(10, 16);
    step(20, 16);
    expect(onNavigate).toHaveBeenCalledWith("one");
    expect(onCommit).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(400));
  });

it("steps .seg once per slide and only hands the next slide to the outer pager", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onCommit = vi.fn();
    const onNavigate = vi.fn();
    const renderNested = (index: number, tabIndex: number) => (
      <SwipeTabs enabled tabs={["home", "planner", "workouts"]} activeIndex={tabIndex} onNavigate={onNavigate}>
        <SwipeSwitch enabled index={index} count={2} onCommit={onCommit}>
          <div className="seg" data-swipe-group="">
            <button type="button" data-swipe-label="">Mode</button>
          </div>
        </SwipeSwitch>
      </SwipeTabs>
    );
    const { container, rerender } = render(renderNested(0, 1));
    const seg = container.querySelector(".seg") as HTMLElement;
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 1440, configurable: true });
    const step = (dx: number, gap = 16) => {
      now += gap;
      seg.dispatchEvent(wheelEvent(dx, 0));
    };

    // One physical left slide over .seg: ramps in, commits exercises →
    // programs, then a long inertia tail must neither step again nor reach the
    // outer pager.
    step(-2);
    step(-8);
    step(-16);
    expect(onCommit).toHaveBeenCalledWith(1);
    rerender(renderNested(1, 1));
    for (const [dx, gap] of [
      [-40, 16], [-60, 32], [-50, 80], [-30, 120], [-20, 16], [-12, 95], [-6, 140], [-2, 150],
    ] as const) step(dx, gap);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalled();

    // After a real finger lift, the next left slide at the last .seg item has
    // no inner step, so the outer pager takes exactly one turn to Workouts.
    now += 260;
    step(-2);
    step(-8);
    step(-16);
    step(-40);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith("workouts");
    act(() => vi.advanceTimersByTime(400));
  });

it("steps .seg and hands off on the next slide without waiting for a quiet gap", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onCommit = vi.fn();
    const onNavigate = vi.fn();
    const renderNested = (index: number, tabIndex: number) => (
      <SwipeTabs enabled tabs={["home", "planner", "workouts"]} activeIndex={tabIndex} onNavigate={onNavigate}>
        <SwipeSwitch enabled index={index} count={2} onCommit={onCommit}>
          <div className="seg" data-swipe-group="">
            <button type="button" data-swipe-label="">Mode</button>
          </div>
        </SwipeSwitch>
      </SwipeTabs>
    );
    const { container, rerender } = render(renderNested(0, 1));
    const seg = container.querySelector(".seg") as HTMLElement;
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 1440, configurable: true });
    const step = (dx: number, gap = 16) => {
      now += gap;
      seg.dispatchEvent(wheelEvent(dx, 0));
    };

    // Slide 1: exercises → programs, then a decaying inertia tail.
    step(-2);
    step(-8);
    step(-16);
    expect(onCommit).toHaveBeenCalledWith(1);
    rerender(renderNested(1, 1));
    for (const dx of [-30, -20, -10, -5, -2]) step(dx);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalled();

    // Slide 2 ramps up right away at the last .seg item: the inner group
    // unlocks on the fresh ramp and hands the slide to the outer pager.
    step(-2);
    step(-8);
    step(-20);
    step(-35);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith("workouts");
    act(() => vi.advanceTimersByTime(400));
  });

it("shows Volume first when turning onto Stats, then steps to Ready on the next slide", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onCommit = vi.fn();
    const onNavigate = vi.fn();
    const Harness = () => {
      const [tabIndex, setTabIndex] = useState(0);
      const [modeIndex, setModeIndex] = useState(0);
      return (
        <SwipeTabs
          enabled
          tabs={["journal", "balance"]}
          activeIndex={tabIndex}
          onNavigate={(tab) => {
            onNavigate(tab);
            setTabIndex(tab === "balance" ? 1 : 0);
          }}
        >
          {tabIndex === 1 ? (
            <SwipeSwitch
              enabled
              index={modeIndex}
              count={5}
              claim="panel"
              onCommit={(next) => {
                onCommit(next);
                setModeIndex(next);
              }}
            >
              <div className="balance-view">Mode {modeIndex}</div>
            </SwipeSwitch>
          ) : (
            <p>Journal</p>
          )}
        </SwipeTabs>
      );
    };
    const { container } = render(<Harness />);
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 1440, configurable: true });
    const stepOn = (target: HTMLElement) => (dx: number, gap = 16) => {
      now += gap;
      act(() => {
        target.dispatchEvent(wheelEvent(dx, 0));
      });
    };

    // Slide 1 turns Journal → Stats while Volume (first mode) is displayed.
    const onJournal = stepOn(container.querySelector("p") as HTMLElement);
    onJournal(-2);
    onJournal(-6);
    onJournal(-14);
    expect(onNavigate).toHaveBeenCalledWith("balance");
    expect(container.querySelector(".balance-view")).toHaveTextContent("Mode 0");

    // The same slide's long inertia tail arrives after the Stats inner group
    // mounted: it must not step Volume → Ready within one physical swipe.
    const onStats = stepOn(container.querySelector(".balance-view") as HTMLElement);
    for (const [dx, gap] of [
      [-40, 16], [-60, 32], [-50, 80], [-30, 120], [-20, 16], [-12, 95], [-6, 140], [-2, 150],
    ] as const) onStats(dx, gap);
    expect(onCommit).not.toHaveBeenCalled();
    expect(container.querySelector(".balance-view")).toHaveTextContent("Mode 0");

    // The next slide can start without a quiet pause: it ramps out of the tail
    // and steps Volume → Ready once, then its own tail is locked.
    onStats(-2);
    onStats(-8);
    onStats(-20);
    onStats(-35);
    expect(onCommit).toHaveBeenCalledWith(1);
    expect(container.querySelector(".balance-view")).toHaveTextContent("Mode 1");
    for (const dx of [-30, -20, -10, -3]) onStats(dx);
    expect(onCommit).toHaveBeenCalledTimes(1);

    // After a real finger lift, another slide steps Ready → Recovering.
    now += 260;
    onStats(-2);
    onStats(-8);
    onStats(-20);
    onStats(-35);
    expect(onCommit).toHaveBeenCalledWith(2);
    act(() => vi.advanceTimersByTime(400));
  });

it("turns back to Home after programs → exercises on a fast continuous right slide", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onCommit = vi.fn();
    const onNavigate = vi.fn();
    const renderBuild = (tabIndex: number, modeIndex: number) => (
      <SwipeTabs enabled tabs={["home", "planner"]} activeIndex={tabIndex} onNavigate={onNavigate}>
        <SwipeSwitch enabled index={modeIndex} count={2} claim="tabs" onCommit={onCommit}>
          <div className="seg" data-swipe-group="">
            <button type="button" data-swipe-label="">Mode</button>
          </div>
          <p className="build-body">Build {modeIndex}</p>
        </SwipeSwitch>
      </SwipeTabs>
    );
    const { container, rerender } = render(renderBuild(1, 1));
    const seg = container.querySelector(".seg button") as HTMLElement;
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 1440, configurable: true });
    const stepOn = (target: HTMLElement) => (dx: number, gap = 16) => {
      now += gap;
      act(() => { target.dispatchEvent(wheelEvent(dx, 0)); });
    };

    // Step programs → exercises (right), then a decaying inertia tail.
    const onSeg = stepOn(seg);
    onSeg(2);
    onSeg(10);
    onSeg(30);
    expect(onCommit).toHaveBeenCalledWith(0);
    rerender(renderBuild(1, 0));
    // The tail thins out but stops above the tiny-start band.
    for (const dx of [40, 25, 18, 16]) onSeg(dx);
    expect(onNavigate).not.toHaveBeenCalled();

    // The next right slide starts fast (no quiet gap, no small ramp-in): the
    // inner group has no step at exercises, so it must hand this slide to the
    // outer pager instead of swallowing it whole.
    onSeg(22);
    onSeg(38);
    onSeg(45);
    onSeg(45);
    expect(onNavigate).toHaveBeenCalledWith("home");
    expect(onCommit).toHaveBeenCalledTimes(1);
    onSeg(35);
    expect(onNavigate).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(400));
  });

it("responds to an immediate right slide back to Home after Home → Build", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onCommit = vi.fn();
    const onNavigate = vi.fn();
    const renderBuild = (tabIndex: number, modeIndex: number) => (
      <SwipeTabs enabled tabs={["home", "planner"]} activeIndex={tabIndex} onNavigate={onNavigate}>
        <SwipeSwitch enabled index={modeIndex} count={2} claim="tabs" onCommit={onCommit}>
          <div className="seg" data-swipe-group="">
            <button type="button" data-swipe-label="">Mode</button>
          </div>
          <p className="build-body">Build {modeIndex}</p>
        </SwipeSwitch>
      </SwipeTabs>
    );
    const { container, rerender } = render(renderBuild(0, 0));
    const root = container.querySelector(".swipe-tabs") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { value: 1440, configurable: true });
    const stepOn = (target: HTMLElement) => (dx: number, gap = 16) => {
      now += gap;
      act(() => { target.dispatchEvent(wheelEvent(dx, 0)); });
    };

    // Left slide Home → Build exercises over the page body.
    const onBody = stepOn(container.querySelector(".build-body") as HTMLElement);
    onBody(-2);
    onBody(-6);
    onBody(-14);
    onBody(-30);
    expect(onNavigate).toHaveBeenCalledWith("planner");
    rerender(renderBuild(1, 0));

    // Tail over the .seg strip must not step exercises → programs.
    const onSeg = stepOn(container.querySelector(".seg button") as HTMLElement);
    for (const dx of [-40, -30, -18, -10, -5]) onSeg(dx);
    expect(onCommit).not.toHaveBeenCalled();

    // An immediate right slide over the strip turns back to Home.
    onSeg(3);
    onSeg(7);
    onSeg(20);
    onSeg(35);
    onSeg(35);
    expect(onNavigate).toHaveBeenLastCalledWith("home");
    expect(onCommit).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(400));
  });

it("steps line-mode wheel events and commits a zero-delta flick in both directions", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onCommit = vi.fn();
    const { container } = render(
      <SwipeSwitch enabled index={1} count={3} onCommit={onCommit}>
        <div data-swipe-group="true">Tabs</div>
      </SwipeSwitch>,
    );
    const strip = container.querySelector("[data-swipe-group]") as HTMLElement;
    const lineWheel = (deltaX: number) => {
      const event = new WheelEvent("wheel", { deltaX, deltaY: 0, bubbles: true, cancelable: true });
      Object.defineProperty(event, "deltaMode", { value: 1 });
      return event;
    };

    now = 0;
    act(() => { strip.dispatchEvent(lineWheel(-2)); });
    now = 16;
    act(() => { strip.dispatchEvent(lineWheel(-1)); });
    expect(onCommit).toHaveBeenCalledWith(2);
    act(() => vi.advanceTimersByTime(400));

    onCommit.mockClear();
    now = 400;
    act(() => { strip.dispatchEvent(wheelEvent(-35, 0)); });
    now = 416;
    act(() => { strip.dispatchEvent(wheelEvent(0, 0)); });
    expect(onCommit).toHaveBeenCalledWith(2);
    act(() => vi.advanceTimersByTime(400));

    onCommit.mockClear();
    now = 800;
    act(() => { strip.dispatchEvent(wheelEvent(35, 0)); });
    now = 816;
    act(() => { strip.dispatchEvent(wheelEvent(0, 0)); });
    expect(onCommit).toHaveBeenCalledWith(0);
    act(() => vi.advanceTimersByTime(400));
  });
  });
});
