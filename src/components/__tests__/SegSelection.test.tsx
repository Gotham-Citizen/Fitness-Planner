import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SegSelection } from "../atoms";

import "../../utils/i18n";

describe("SegSelection (part 1)", () => {
const rect = (left: number, width: number): DOMRect =>
  ({
    left,
    right: left + width,
    top: 0,
    bottom: 40,
    width,
    height: 40,
    x: left,
    y: 0,
    toJSON: () => ({}),
  }) as DOMRect;

const boxes: Record<string, { left: number; width: number }> = {};

const trackBox = { left: 0, width: 300 };

const installObserver = () => {
  const callbacks: ResizeObserverCallback[] = [];
  class FakeResizeObserver {
    // A class constructor cannot be an arrow; the repo's arrow-only rule is waived.
    // eslint-disable-next-line no-restricted-syntax
    constructor(cb: ResizeObserverCallback) {
      callbacks.push(cb);
    }
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  }
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  return {
    callbacks,
    trigger: () =>
      act(() => {
        for (const cb of callbacks) cb([], {} as ResizeObserver);
      }),
  };
};

const renderPill = (index: number, count = 3) => {
  const utils = render(
    <div id="track">
      <SegSelection index={index} count={count} />
      <button id="b0" type="button">A</button>
      <button id="b1" type="button">B</button>
      <button id="b2" type="button">C</button>
    </div>,
  );
  return { ...utils, pill: utils.container.querySelector(".seg-sel") as HTMLElement };
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  boxes.b0 = { left: 0, width: 100 };
  boxes.b1 = { left: 100, width: 100 };
  boxes.b2 = { left: 200, width: 100 };
  trackBox.left = 0;
  trackBox.width = 300;
});

// Method shorthand keeps the repo's arrow-only rule happy while preserving `this`.
const rectOf = {
  // Method syntax preserves `this`; the repo's arrow-only rule is waived here.
  // eslint-disable-next-line no-restricted-syntax
  getBoundingClientRect(this: HTMLElement): DOMRect {
    const box = this.id === "track" ? trackBox : boxes[this.id];
    if (!box) return rect(0, 0);
    return rect(box.left, box.width);
  },
}.getBoundingClientRect;

const installRects = () => {
  boxes.b0 = { left: 0, width: 100 };
  boxes.b1 = { left: 100, width: 100 };
  boxes.b2 = { left: 200, width: 100 };
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(rectOf);
};

describe("SegSelection", () => {
  it("snaps on first layout and tweens when the selected slot moves", () => {
    vi.useFakeTimers();
    installRects();
    const { pill, rerender } = renderPill(0);

    expect(pill.style.transition).toBe("none");
    expect(pill.style.getPropertyValue("--seg-x")).toBe("0px");
    expect(pill.style.getPropertyValue("--seg-w")).toBe("100px");

    rerender(
      <div id="track">
        <SegSelection index={1} count={3} />
        <button id="b0" type="button">A</button>
        <button id="b1" type="button">B</button>
        <button id="b2" type="button">C</button>
      </div>,
    );

    // Stretch spans the old and new slots.
    expect(pill.style.transition).toContain("190ms");
    expect(pill.style.getPropertyValue("--seg-x")).toBe("0px");
    expect(pill.style.getPropertyValue("--seg-w")).toBe("200px");

    act(() => vi.advanceTimersByTime(190));
    // Lands on the new slot with the overshoot curve.
    expect(pill.style.transition).toContain("400ms");
    expect(pill.style.getPropertyValue("--seg-x")).toBe("100px");
    expect(pill.style.getPropertyValue("--seg-w")).toBe("100px");
  });

  it("repaints the landing target with the latest measured box", () => {
    vi.useFakeTimers();
    installRects();
    const { pill, rerender } = renderPill(0);
    rerender(
      <div id="track">
        <SegSelection index={2} count={3} />
        <button id="b0" type="button">A</button>
        <button id="b1" type="button">B</button>
        <button id="b2" type="button">C</button>
      </div>,
    );
    boxes.b2 = { left: 215, width: 110 };
    act(() => vi.advanceTimersByTime(190));
    expect(pill.style.getPropertyValue("--seg-x")).toBe("215px");
    expect(pill.style.getPropertyValue("--seg-w")).toBe("110px");
  });

  it("snaps without a tween when reduced motion is requested", () => {
    vi.useFakeTimers();
    installRects();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    const { pill, rerender } = renderPill(0);
    rerender(
      <div id="track">
        <SegSelection index={1} count={3} />
        <button id="b0" type="button">A</button>
        <button id="b1" type="button">B</button>
        <button id="b2" type="button">C</button>
      </div>,
    );
    expect(pill.style.transition).toBe("none");
    expect(pill.style.getPropertyValue("--seg-x")).toBe("100px");
    act(() => vi.advanceTimersByTime(500));
    expect(pill.style.transition).toBe("none");
    expect(pill.style.getPropertyValue("--seg-w")).toBe("100px");
  });

  it("ignores an equal-x move and paints without a transition", () => {
    vi.useFakeTimers();
    installRects();
    const { pill, rerender } = renderPill(0);
    boxes.b1 = { left: 0.2, width: 120 };
    rerender(
      <div id="track">
        <SegSelection index={1} count={3} />
        <button id="b0" type="button">A</button>
        <button id="b1" type="button">B</button>
        <button id="b2" type="button">C</button>
      </div>,
    );
    expect(pill.style.transition).toBe("none");
    expect(pill.style.getPropertyValue("--seg-x")).toBe("0.2px");
    expect(pill.style.getPropertyValue("--seg-w")).toBe("120px");
  });

  it("keeps the last box when the pane is hidden and re-measures on resize", () => {
    vi.useFakeTimers();
    installRects();
    const { trigger } = installObserver();
    const { pill, rerender } = renderPill(0);
    expect(pill.style.getPropertyValue("--seg-w")).toBe("100px");

    // Hidden pane measures 0: keep the previous box.
    boxes.b0 = { left: 0, width: 0 };
    rerender(
      <div id="track">
        <SegSelection index={0} count={3} />
        <button id="b0" type="button">A</button>
        <button id="b1" type="button">B</button>
        <button id="b2" type="button">C</button>
      </div>,
    );
    expect(pill.style.getPropertyValue("--seg-w")).toBe("100px");

    // Track is back with a different slot width: observer repaints.
    boxes.b0 = { left: 10, width: 140 };
    trigger();
    expect(pill.style.getPropertyValue("--seg-x")).toBe("10px");
    expect(pill.style.getPropertyValue("--seg-w")).toBe("140px");

    // Same box again: the observer ignores it.
    pill.style.transition = "sentinel";
    trigger();
    expect(pill.style.transition).toBe("sentinel");
  });

  it("skips resize repaints during a tween", () => {
    vi.useFakeTimers();
    installRects();
    const { trigger } = installObserver();
    const { pill, rerender } = renderPill(0);
    rerender(
      <div id="track">
        <SegSelection index={1} count={3} />
        <button id="b0" type="button">A</button>
        <button id="b1" type="button">B</button>
        <button id="b2" type="button">C</button>
      </div>,
    );
    const stretchTransition = pill.style.transition;
    boxes.b1 = { left: 150, width: 100 };
    trigger();
    expect(pill.style.transition).toBe(stretchTransition);
    expect(pill.style.getPropertyValue("--seg-x")).toBe("0px");
  });

  it("ignores an observer callback when the pane is hidden", () => {
    vi.useFakeTimers();
    installRects();
    const { trigger } = installObserver();
    const { pill } = renderPill(0);
    boxes.b0 = { left: 0, width: 0 };
    pill.style.transition = "sentinel";
    trigger();
    expect(pill.style.transition).toBe("sentinel");
  });

  it("does nothing without a track, without buttons, or without ResizeObserver", () => {
    vi.useFakeTimers();
    const { container } = render(<SegSelection index={0} count={2} />);
    const pill = container.querySelector(".seg-sel") as HTMLElement;
    expect(pill.style.transition).toBe("");
    expect(pill.style.getPropertyValue("--seg-x")).toBe("");

    installRects();
    vi.stubGlobal("ResizeObserver", undefined);
    const { container: noButtons } = render(
      <div id="track">
        <SegSelection index={5} count={3} />
        <button id="b0" type="button">A</button>
      </div>,
    );
    expect((noButtons.querySelector(".seg-sel") as HTMLElement).style.transition).toBe("");

    const { container: short } = render(
      <div id="track">
        <SegSelection index={1} count={2} />
        <button id="b1" type="button">B</button>
      </div>,
    );
    expect(short.querySelector(".seg-sel")).toBeInTheDocument();
  });

  it("clears a pending tween when unmounted", () => {
    vi.useFakeTimers();
    installRects();
    const { rerender, unmount } = renderPill(0);
    rerender(
      <div id="track">
        <SegSelection index={1} count={3} />
        <button id="b0" type="button">A</button>
        <button id="b1" type="button">B</button>
        <button id="b2" type="button">C</button>
      </div>,
    );
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("removes ancestor scale from the measured pill box", () => {
    vi.useFakeTimers();
    installRects();
    const { trigger } = installObserver();
    const { container, pill } = renderPill(0);
    const track = container.querySelector("#track") as HTMLElement;
    Object.defineProperty(track, "offsetWidth", { configurable: true, value: 300 });
    // A page-turn surface scales the whole track to 0.5 while the page mounts.
    trackBox.width = 150;
    boxes.b0 = { left: 10, width: 50 };
    trigger();
    expect(pill.style.getPropertyValue("--seg-x")).toBe("20px");
    expect(pill.style.getPropertyValue("--seg-w")).toBe("100px");
  });

  it("falls back to the measured target when the landing remeasure fails", () => {
    vi.useFakeTimers();
    installRects();
    const { pill, rerender } = renderPill(0);
    rerender(
      <div id="track">
        <SegSelection index={1} count={3} />
        <button id="b0" type="button">A</button>
        <button id="b1" type="button">B</button>
        <button id="b2" type="button">C</button>
      </div>,
    );
    boxes.b1 = { left: 100, width: 0 };
    act(() => vi.advanceTimersByTime(190));
    expect(pill.style.getPropertyValue("--seg-x")).toBe("100px");
    expect(pill.style.getPropertyValue("--seg-w")).toBe("100px");
  });
});
});

describe("SegSelection (part 2)", () => {
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("atoms", () => {
it("renders the selection pill and snaps on layout", () => {
    const { container } = render(
      <div className="seg">
        <SegSelection index={1} count={3} />
      </div>,
    );
    expect(container.querySelector(".seg-sel")).toBeInTheDocument();
  });
  });
});
