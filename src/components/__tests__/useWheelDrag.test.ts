import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useWheelDrag } from "../molecules/DayWheel/useWheelDrag";
import { ITEM_HEIGHT } from "../molecules/DayWheel/wheelDragModel";

describe("useWheelDrag (part 1)", () => {
let now = 1000;

let rafQueue: Array<(t: number) => void> = [];

let rafId = 0;

let reduced = false;

const media = () => ({
  matches: reduced,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const pointerEvent = (props: Record<string, unknown> = {}) => ({
  pointerId: 1,
  pointerType: "touch",
  button: 0,
  clientY: 100,
  preventDefault: vi.fn(),
  currentTarget: {
    setPointerCapture: vi.fn(),
    hasPointerCapture: vi.fn(() => true),
    releasePointerCapture: vi.fn(),
  },
  ...props,
}) as never;

const flushRaf = (time: number) => {
  const pending = rafQueue;
  rafQueue = [];
  for (const cb of pending) cb(time);
};

beforeEach(() => {
  now = 1000;
  rafQueue = [];
  rafId = 0;
  reduced = false;
  vi.stubGlobal("matchMedia", vi.fn(media));
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
    rafQueue.push(cb);
    rafId += 1;
    return rafId;
  }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  Object.defineProperty(navigator, "vibrate", { value: vi.fn(), configurable: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const setup = (options: { count?: number; valueIndex?: number; disabled?: boolean } = {}) => {
  const onCommit = vi.fn();
  const hook = renderHook(
    ({ count = options.count ?? 5, valueIndex = options.valueIndex ?? 1, disabled = options.disabled ?? false }) =>
      useWheelDrag({ count, valueIndex, onCommit, disabled }),
    { initialProps: { count: options.count ?? 5, valueIndex: options.valueIndex ?? 1, disabled: options.disabled ?? false } },
  );
  return { ...hook, onCommit };
};

const attachRefs = (result: ReturnType<typeof setup>["result"]) => {
  const viewport = document.createElement("div");
  viewport.getBoundingClientRect = () => ({
    top: 0, bottom: 220, left: 0, right: 100, width: 100, height: 220, x: 0, y: 0, toJSON: () => ({}),
  }) as DOMRect;
  viewport.focus = vi.fn();
  const track = document.createElement("div");
  result.current.viewportRef.current = viewport;
  result.current.trackRef.current = track;
  return { viewport, track };
};

describe("useWheelDrag", () => {
  it("guards disabled, secondary mouse button and duplicate gestures", () => {
    const disabled = setup({ disabled: true });
    attachRefs(disabled.result);
    disabled.result.current.onPointerDown(pointerEvent());
    expect(disabled.result.current.dragging).toBe(false);

    const { result } = setup();
    attachRefs(result);
    result.current.onPointerDown(pointerEvent({ pointerType: "mouse", button: 2 }));
    expect(result.current.dragging).toBe(false);
    expect(result.current.viewportRef.current?.focus).not.toHaveBeenCalled();

    act(() => result.current.onPointerDown(pointerEvent({ pointerId: 7 })));
    expect(result.current.dragging).toBe(true);
    expect(result.current.viewportRef.current?.focus).toHaveBeenCalled();
    // A second press while a gesture is active is ignored.
    act(() => result.current.onPointerDown(pointerEvent({ pointerId: 8 })));
    expect(result.current.viewportRef.current?.focus).toHaveBeenCalledTimes(1);

    // Moves and ups with another pointer id are ignored.
    act(() => result.current.onPointerMove(pointerEvent({ pointerId: 9, clientY: 40 })));
    act(() => result.current.onPointerUp(pointerEvent({ pointerId: 9, clientY: 40 })));
    act(() => result.current.onPointerCancel(pointerEvent({ pointerId: 9 })));
    expect(result.current.dragging).toBe(true);

    act(() => result.current.onPointerMove(pointerEvent({ pointerId: 7, clientY: 80 })));
    act(() => result.current.onPointerUp(pointerEvent({ pointerId: 7, clientY: 80 })));
    expect(result.current.dragging).toBe(false);
  });

  it("ignores moves with no gesture and lost capture without a gesture", () => {
    const { result } = setup();
    attachRefs(result);
    result.current.onPointerMove(pointerEvent());
    result.current.onPointerCancel(pointerEvent());
    result.current.onLostPointerCapture();
    expect(result.current.dragging).toBe(false);
    expect(result.current.activeIndex).toBe(1);
  });

  it("snaps on release with low velocity and commits the nearest row", () => {
    const { result, onCommit } = setup();
    const { track } = attachRefs(result);
    result.current.onPointerDown(pointerEvent({ clientY: 100 }));
    now = 1050;
    result.current.onPointerMove(pointerEvent({ clientY: 60 }));
    expect(track.style.transform).toContain("translate3d");
    now = 1060;
    result.current.onPointerUp(pointerEvent({ clientY: 60 }));
    expect(result.current.dragging).toBe(false);
    // Animation is in flight until the frames run.
    expect(rafQueue.length).toBe(1);
    flushRaf(now);
    flushRaf(now + 200);
    expect(onCommit).toHaveBeenCalledWith(2);
  });

  it("keeps momentum when released while moving and stops at the top bound", () => {
    const { result, onCommit } = setup({ valueIndex: 0 });
    attachRefs(result);
    result.current.onPointerDown(pointerEvent({ clientY: 100 }));
    now = 1010;
    result.current.onPointerMove(pointerEvent({ clientY: 90 }));
    now = 1020;
    result.current.onPointerMove(pointerEvent({ clientY: 20 }));
    now = 1030;
    result.current.onPointerUp(pointerEvent({ clientY: 20 }));
    // Momentum started with a frame scheduled.
    expect(rafQueue.length).toBeGreaterThan(0);
    // Drive the animation to completion, including the clamp at the end.
    for (let i = 0; i < 20; i += 1) {
      now += 16;
      act(() => flushRaf(now));
      if (rafQueue.length === 0) break;
    }
    expect(result.current.activeIndex).toBeGreaterThanOrEqual(1);
    expect(onCommit).toHaveBeenCalled();
  });

  it("clamps momentum at the bottom bound", () => {
    const { result } = setup({ valueIndex: 4 });
    attachRefs(result);
    result.current.onPointerDown(pointerEvent({ clientY: 100 }));
    now = 1010;
    result.current.onPointerMove(pointerEvent({ clientY: 200 }));
    now = 1020;
    result.current.onPointerMove(pointerEvent({ clientY: 260 }));
    now = 1030;
    result.current.onPointerUp(pointerEvent({ clientY: 260 }));
    for (let i = 0; i < 20; i += 1) {
      now += 16;
      act(() => flushRaf(now));
      if (rafQueue.length === 0) break;
    }
    expect(result.current.activeIndex).toBe(4);
  });

  it("snaps immediately when reduced motion is on", () => {
    reduced = true;
    const { result, onCommit } = setup();
    attachRefs(result);
    result.current.onPointerDown(pointerEvent({ clientY: 100 }));
    now = 1010;
    result.current.onPointerMove(pointerEvent({ clientY: 60 }));
    now = 1020;
    result.current.onPointerMove(pointerEvent({ clientY: 10 }));
    now = 1030;
    result.current.onPointerUp(pointerEvent({ clientY: 10 }));
    expect(onCommit).toHaveBeenCalledWith(expect.any(Number));
    expect(rafQueue.length).toBe(0);
  });

  it("commits a tap on the row under the pointer and ignores a missing viewport", () => {
    const { result, onCommit } = setup();
    attachRefs(result);
    act(() => result.current.onPointerDown(pointerEvent({ clientY: 100 })));
    act(() => result.current.onPointerUp(pointerEvent({ clientY: 160 })));
    act(() => { flushRaf(now); flushRaf(now + 200); });
    expect(onCommit).toHaveBeenCalledWith(2);

    // Cancel and lost capture both settle the wheel.
    act(() => result.current.onPointerDown(pointerEvent({ pointerId: 2, clientY: 100 })));
    now = 1040;
    act(() => result.current.onPointerMove(pointerEvent({ pointerId: 2, clientY: 160 })));
    act(() => result.current.onPointerCancel(pointerEvent({ pointerId: 2 })));
    expect(result.current.dragging).toBe(false);
    act(() => result.current.onPointerDown(pointerEvent({ pointerId: 3, clientY: 100 })));
    now = 1050;
    act(() => result.current.onPointerMove(pointerEvent({ pointerId: 3, clientY: 160 })));
    act(() => result.current.onLostPointerCapture());
    expect(result.current.dragging).toBe(false);

    // Release with no viewport attached returns without committing a tap.
    const detached = setup();
    act(() => detached.result.current.onPointerDown(pointerEvent({ clientY: 100 })));
    act(() => detached.result.current.onPointerUp(pointerEvent({ clientY: 100 })));
    expect(detached.onCommit).not.toHaveBeenCalled();
  });

  it("handles keyboard navigation, boundaries and no-op commits", () => {
    const { result, onCommit } = setup({ valueIndex: 0 });
    attachRefs(result);
    const key = (k: string) => ({ key: k, preventDefault: vi.fn() }) as never;

    result.current.onKeyDown(key("ArrowDown"));
    expect(onCommit).toHaveBeenLastCalledWith(1);
    result.current.onKeyDown(key("ArrowUp"));
    expect(onCommit).toHaveBeenLastCalledWith(0);
    result.current.onKeyDown(key("Home"));
    expect(onCommit).toHaveBeenLastCalledWith(0);
    result.current.onKeyDown(key("End"));
    expect(onCommit).toHaveBeenLastCalledWith(4);
    result.current.onKeyDown(key("ArrowUp"));
    expect(onCommit).toHaveBeenLastCalledWith(3);
    result.current.onKeyDown(key("Enter"));
    result.current.onKeyDown(key(" "));
    result.current.onKeyDown(key("x"));
    expect(onCommit).toHaveBeenCalledTimes(4);

    // Re-committing the current value is a no-op.
    result.current.onKeyDown(key("ArrowUp"));
    expect(onCommit).toHaveBeenLastCalledWith(2);
    result.current.onKeyDown(key("Enter"));

    const disabled = setup({ disabled: true });
    disabled.result.current.onKeyDown(key("ArrowDown"));
    expect(disabled.onCommit).not.toHaveBeenCalled();

    const empty = setup({ count: 0, valueIndex: 0 });
    empty.result.current.onKeyDown(key("ArrowDown"));
    expect(empty.onCommit).not.toHaveBeenCalled();
  });

  it("cancels any in-flight animation on unmount and follows the external value", () => {
    const { result, rerender, unmount } = setup();
    const { track } = attachRefs(result);
    result.current.onKeyDown({ key: "End", preventDefault: vi.fn() } as never);
    expect(track.style.transform).toContain("-176px");

    rerender({ count: 5, valueIndex: 3, disabled: false });
    expect(result.current.activeIndex).toBe(3);
    expect(track.style.transform).toContain("-132px");

    // Start an animated snap, then unmount mid-flight.
    result.current.onPointerDown(pointerEvent({ pointerId: 5, clientY: 100 }));
    now = 1060;
    result.current.onPointerMove(pointerEvent({ pointerId: 5, clientY: 70 }));
    now = 1070;
    result.current.onPointerUp(pointerEvent({ pointerId: 5, clientY: 70 }));
    expect(rafQueue.length).toBeGreaterThan(0);
    const cancel = cancelAnimationFrame as unknown as ReturnType<typeof vi.fn>;
    unmount();
    expect(cancel).toHaveBeenCalled();
  });

  it("handles a zero-count wheel without crashing", () => {
    const { result } = setup({ count: 0, valueIndex: 0 });
    attachRefs(result);
    expect(result.current.activeIndex).toBe(0);
    result.current.onPointerDown(pointerEvent({ clientY: 100 }));
    result.current.onPointerUp(pointerEvent({ clientY: 100 }));
    expect(result.current.dragging).toBe(false);
  });

  it("uses the item height when tapping below the first row", () => {
    const { result, onCommit } = setup();
    attachRefs(result);
    result.current.onPointerDown(pointerEvent({ pointerId: 11, clientY: 5 }));
    result.current.onPointerUp(pointerEvent({ pointerId: 11, clientY: 5 }));
    flushRaf(now);
    flushRaf(now + 200);
    expect(onCommit).toHaveBeenCalledWith(0);
    expect(ITEM_HEIGHT).toBe(44);
  });
});
});

describe("useWheelDrag (part 2)", () => {
const mediaQuery = () => ({
  matches: false,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

let now = 1000;

let rafQueue: Array<(t: number) => void> = [];

let rafId = 0;

const flushRaf = (time: number) => {
  const pending = rafQueue;
  rafQueue = [];
  for (const cb of pending) cb(time);
};

const pointerEvent = (props: Record<string, unknown> = {}) => ({
  pointerId: 1,
  pointerType: "touch",
  button: 0,
  clientY: 100,
  preventDefault: vi.fn(),
  currentTarget: {
    setPointerCapture: vi.fn(),
    hasPointerCapture: vi.fn(() => true),
    releasePointerCapture: vi.fn(),
  },
  ...props,
}) as never;

beforeEach(() => {
  now = 1000;
  rafQueue = [];
  rafId = 0;
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery));
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
    rafQueue.push(cb);
    rafId += 1;
    return rafId;
  }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useWheelDrag branch edges", () => {
  it("covers zero-count snapping, long drags and stale release samples", () => {
    const zero = renderHook(() => useWheelDrag({ count: 0, valueIndex: 0, onCommit: vi.fn() }));
    const zeroViewport = document.createElement("div");
    zeroViewport.getBoundingClientRect = () => ({
      top: 0, bottom: 220, left: 0, right: 100, width: 100, height: 220, x: 0, y: 0, toJSON: () => ({}),
    }) as DOMRect;
    zero.result.current.viewportRef.current = zeroViewport;
    zero.result.current.onPointerDown(pointerEvent({ clientY: 100 }));
    zero.result.current.onPointerUp(pointerEvent({ clientY: 100 }));
    flushRaf(now);
    flushRaf(now + 200);

    const onCommit = vi.fn();
    const { result } = renderHook(() =>
      useWheelDrag({ count: 5, valueIndex: 1, onCommit }),
    );
    const viewport = document.createElement("div");
    viewport.getBoundingClientRect = () => ({
      top: 0, bottom: 220, left: 0, right: 100, width: 100, height: 220, x: 0, y: 0, toJSON: () => ({}),
    }) as DOMRect;
    result.current.viewportRef.current = viewport;

    act(() => result.current.onPointerDown(pointerEvent({ pointerId: 21, clientY: 100 })));
    now = 1010;
    act(() => result.current.onPointerMove(pointerEvent({ pointerId: 21, clientY: 90 })));
    now = 1020;
    act(() => result.current.onPointerMove(pointerEvent({ pointerId: 21, clientY: 80 })));
    now = 1200;
    act(() => result.current.onPointerMove(pointerEvent({ pointerId: 21, clientY: 70 })));
    now = 1400;
    act(() => result.current.onPointerUp(pointerEvent({ pointerId: 21, clientY: 70 })));
    flushRaf(now);
    flushRaf(now + 200);

    act(() => result.current.onPointerDown(pointerEvent({ pointerId: 22, clientY: 100 })));
    now = 2000;
    act(() => result.current.onPointerMove(pointerEvent({ pointerId: 22, clientY: 90 })));
    act(() => result.current.onPointerMove(pointerEvent({ pointerId: 22, clientY: 80 })));
    act(() => result.current.onPointerUp(pointerEvent({ pointerId: 22, clientY: 80 })));
    flushRaf(now);
    flushRaf(now + 200);
    expect(onCommit).toHaveBeenCalled();
    expect(ITEM_HEIGHT).toBe(44);
  });
});
});
