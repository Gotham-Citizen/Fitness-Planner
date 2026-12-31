import { render, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useOverscrollBounce } from "../useOverscrollBounce";

type Point = { x: number; y: number };

const fireTouch = (target: EventTarget, type: string, points: Point[], cancelable = true) => {
  const event = new Event(type, { bubbles: true, cancelable });
  Object.defineProperty(event, "touches", {
    value: points.map((p) => ({ clientX: p.x, clientY: p.y })),
  });
  target.dispatchEvent(event);
  return event;
};

const BounceHarness = () => {
  const ref = useOverscrollBounce();
  return (
    <div className="app-main" data-testid="scroller">
      <div data-testid="content" ref={ref} />
    </div>
  );
};

const NoScrollerHarness = () => {
  const ref = useOverscrollBounce();
  return <div data-testid="bare-content" ref={ref} />;
};

const setScroll = (
  scroller: HTMLElement,
  { scrollTop = 0, clientHeight = 200, scrollHeight = 200 }: { scrollTop?: number; clientHeight?: number; scrollHeight?: number } = {},
) => {
  let top = scrollTop;
  Object.defineProperty(scroller, "scrollTop", {
    get: () => top,
    set: (value: number) => { top = value; },
    configurable: true,
  });
  Object.defineProperty(scroller, "clientHeight", { value: clientHeight, configurable: true });
  Object.defineProperty(scroller, "scrollHeight", { value: scrollHeight, configurable: true });
};

const setupRaf = () => {
  let nextId = 0;
  const frames = new Map<number, FrameRequestCallback>();
  const request = vi.fn((cb: FrameRequestCallback) => {
    nextId += 1;
    frames.set(nextId, cb);
    return nextId;
  });
  const cancel = vi.fn((id: number) => { frames.delete(id); });
  vi.stubGlobal("requestAnimationFrame", request);
  vi.stubGlobal("cancelAnimationFrame", cancel);
  const runNext = (ts: number) => {
    const next = frames.entries().next();
    if (next.done) return false;
    const [id, cb] = next.value;
    frames.delete(id);
    cb(ts);
    return true;
  };
  return { frames, request, cancel, runNext };
};

const stubMotion = (reduced: boolean) => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: reduced })));
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("useOverscrollBounce", () => {
  it("does nothing without content, a scroller, or when motion is reduced", () => {
    stubMotion(false);
    const detached = renderHook(() => useOverscrollBounce());
    expect(detached.result.current.current).toBeNull();

    render(<NoScrollerHarness />);

    stubMotion(true);
    const view = render(<BounceHarness />);
    const scroller = view.getByTestId("scroller");
    const content = view.getByTestId("content");
    setScroll(scroller);
    fireTouch(scroller, "touchstart", [{ x: 0, y: 100 }]);
    fireTouch(scroller, "touchmove", [{ x: 0, y: 140 }]);
    expect(content.style.transform).toBe("");
  });

  it("stretches at the top, releases, and lets the spring settle", () => {
    stubMotion(false);
    const raf = setupRaf();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const view = render(<BounceHarness />);
    const scroller = view.getByTestId("scroller");
    const content = view.getByTestId("content");
    setScroll(scroller);

    // Multi-finger and short/horizontal drags do not start a pull.
    fireTouch(scroller, "touchstart", [{ x: 0, y: 100 }, { x: 5, y: 100 }]);
    fireTouch(scroller, "touchstart", [{ x: 0, y: 100 }]);
    fireTouch(scroller, "touchmove", [{ x: 0, y: 140 }, { x: 5, y: 140 }]);
    fireTouch(scroller, "touchmove", [{ x: 0, y: 103 }]);
    fireTouch(scroller, "touchmove", [{ x: 50, y: 120 }]);
    expect(content.style.transform).toBe("");

    now = 1000;
    const pull = fireTouch(scroller, "touchmove", [{ x: 0, y: 120 }]);
    expect(pull.defaultPrevented).toBe(true);
    expect(content.style.transform).toBe("translate3d(0, 10px, 0)");

    now = 1015;
    fireTouch(scroller, "touchmove", [{ x: 0, y: 140 }]);
    expect(content.style.transform).toBe("translate3d(0, 20px, 0)");

    now = 1030;
    fireTouch(scroller, "touchmove", [{ x: 0, y: 500 }]);
    expect(content.style.transform).toBe("translate3d(0, 120px, 0)");

    // Dragging back past the edge hands the gesture back and starts a spring.
    const reverse = fireTouch(scroller, "touchmove", [{ x: 0, y: 90 }]);
    expect(reverse.defaultPrevented).toBe(false);
    expect(raf.frames.size).toBe(1);

    // A new touch cancels the running spring before it settles.
    fireTouch(scroller, "touchstart", [{ x: 0, y: 100 }]);
    expect(raf.cancel).toHaveBeenCalled();
    expect(raf.frames.size).toBe(0);

    // Stretch again and let the spring run to rest.
    now = 2000;
    fireTouch(scroller, "touchmove", [{ x: 0, y: 200 }]);
    fireTouch(scroller, "touchend", []);
    let ts = 3000;
    let steps = 0;
    while (raf.runNext(ts) && steps < 2000) {
      ts += 16;
      steps += 1;
    }
    expect(content.style.transform).toBe("");
    expect(raf.frames.size).toBe(0);

    // Unmount cancels a pending frame, clears the transform and removes listeners.
    now = 10000;
    fireTouch(scroller, "touchstart", [{ x: 0, y: 100 }]);
    fireTouch(scroller, "touchmove", [{ x: 0, y: 140 }]);
    const beforeUnmount = content.style.transform;
    view.unmount();
    expect(raf.cancel).toHaveBeenCalled();
    expect(content.style.transform).toBe("");
    fireTouch(scroller, "touchmove", [{ x: 0, y: 300 }]);
    expect(content.style.transform).toBe("");
    expect(beforeUnmount).not.toBe("");
  });

  it("handles the bottom edge, idle and flung releases, and touch cancel", () => {
    stubMotion(false);
    const raf = setupRaf();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const view = render(<BounceHarness />);
    const scroller = view.getByTestId("scroller");
    const content = view.getByTestId("content");
    setScroll(scroller, { scrollTop: 100, clientHeight: 100, scrollHeight: 200 });

    // Release at rest does not start a spring.
    fireTouch(scroller, "touchstart", [{ x: 10, y: 100 }]);
    fireTouch(scroller, "touchend", []);
    expect(raf.frames.size).toBe(0);

    // Pull up at the bottom edge; a non-cancelable move is not prevented.
    now = 5000;
    fireTouch(scroller, "touchstart", [{ x: 10, y: 100 }]);
    const pull = fireTouch(scroller, "touchmove", [{ x: 12, y: 90 }], false);
    expect(pull.defaultPrevented).toBe(false);
    expect(content.style.transform).toBe("translate3d(0, -5px, 0)");

    // Reversing past the bottom edge starts a spring.
    now = 5050;
    fireTouch(scroller, "touchmove", [{ x: 12, y: 110 }]);
    expect(raf.frames.size).toBe(1);

    // A new touch cancels the spring, keeping the current stretch as the start.
    now = 5100;
    fireTouch(scroller, "touchstart", [{ x: 10, y: 100 }]);
    expect(raf.cancel).toHaveBeenCalled();
    fireTouch(scroller, "touchmove", [{ x: 10, y: 105 }]);

    // Moving within range and then a quick release keeps the velocity.
    now = 5200;
    fireTouch(scroller, "touchmove", [{ x: 10, y: 90 }]);
    now = 5210;
    fireTouch(scroller, "touchmove", [{ x: 10, y: 80 }]);
    expect(content.style.transform).toBe("translate3d(0, -15px, 0)");
    now = 5210;
    fireTouch(scroller, "touchend", []);
    expect(raf.frames.size).toBe(1);

    // Holding still before release drops the stale velocity.
    now = 6000;
    fireTouch(scroller, "touchstart", [{ x: 10, y: 100 }]);
    now = 6010;
    fireTouch(scroller, "touchmove", [{ x: 10, y: 90 }]);
    now = 6200;
    fireTouch(scroller, "touchend", []);

    // Touch cancel clears velocity and starts the settle spring.
    now = 7000;
    fireTouch(scroller, "touchstart", [{ x: 10, y: 100 }]);
    now = 7010;
    fireTouch(scroller, "touchmove", [{ x: 10, y: 80 }]);
    fireTouch(scroller, "touchcancel", []);
    expect(raf.frames.size).toBe(1);

    // Mid-scroll drags in either direction are ignored.
    view.unmount();
    const second = render(<BounceHarness />);
    const secondScroller = second.getByTestId("scroller");
    setScroll(secondScroller, { scrollTop: 50, clientHeight: 100, scrollHeight: 200 });
    now = 8000;
    fireTouch(secondScroller, "touchstart", [{ x: 10, y: 100 }]);
    now = 8010;
    fireTouch(secondScroller, "touchmove", [{ x: 10, y: 120 }]);
    now = 8020;
    fireTouch(secondScroller, "touchmove", [{ x: 10, y: 80 }]);
    expect(second.getByTestId("content").style.transform).toBe("");
  });
});
