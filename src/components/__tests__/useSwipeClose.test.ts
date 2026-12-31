import { act, renderHook } from "@testing-library/react";
import type {  PointerEvent as ReactPointerEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SWIPE_SETTLE_MS } from "../organisms/EditWorkoutView/editWorkoutModel";
import { useSwipeClose } from "../organisms/EditWorkoutView/useSwipeClose";

const pointer = (init: Partial<ReactPointerEvent<HTMLDivElement>> & { target?: EventTarget } = {}) => {
  const { target, ...rest } = init;
  return {
    button: 0,
    pointerId: 1,
    clientX: 0,
    clientY: 0,
    type: "pointerup",
    target: target ?? document.body,
    ...rest,
  } as unknown as ReactPointerEvent<HTMLDivElement>;
};

const setup = (onClose = vi.fn(), width = 400) => {
  const hook = renderHook(() => useSwipeClose(onClose));
  const page = document.createElement("div");
  Object.defineProperty(page, "clientWidth", { value: width, configurable: true });
  document.body.append(page);
  hook.result.current.pageRef.current = page;
  const handlers = hook.result.current.swipeHandlers;
  return { ...hook, page, handlers, onClose };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("useSwipeClose", () => {
  it("ignores presses outside the left edge, right-clicks and interactive targets", () => {
    const { page, handlers } = setup();

    handlers.onPointerDown(pointer({ clientX: 100, clientY: 50 }));
    handlers.onPointerMove(pointer({ clientX: 300, clientY: 50 }));
    expect(page.classList.contains("is-swiping")).toBe(false);

    handlers.onPointerDown(pointer({ button: 2, clientX: 5, clientY: 50 }));
    handlers.onPointerMove(pointer({ clientX: 300, clientY: 50 }));
    expect(page.classList.contains("is-swiping")).toBe(false);

    const button = document.createElement("button");
    page.append(button);
    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50, target: button }));
    handlers.onPointerMove(pointer({ clientX: 300, clientY: 50 }));
    expect(page.classList.contains("is-swiping")).toBe(false);

    const row = document.createElement("div");
    row.className = "sortable-row";
    page.append(row);
    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50, target: row }));
    handlers.onPointerMove(pointer({ clientX: 300, clientY: 50 }));
    expect(page.classList.contains("is-swiping")).toBe(false);
  });

  it("moves the page with a horizontal drag from the edge", () => {
    const { page, handlers } = setup();

    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50 }));
    // Too small a move does not start the swipe yet.
    handlers.onPointerMove(pointer({ clientX: 9, clientY: 50 }));
    expect(page.classList.contains("is-swiping")).toBe(false);

    handlers.onPointerMove(pointer({ clientX: 80, clientY: 50 }));
    expect(page.classList.contains("is-swiping")).toBe(true);
    expect(page.style.transform).toBe("translate3d(75px, 0, 0)");

    // A move back before the start point clamps to zero.
    handlers.onPointerMove(pointer({ clientX: 0, clientY: 50 }));
    expect(page.style.transform).toBe("translate3d(0px, 0, 0)");
  });

  it("cancels the drag when the pointer scrolls vertically", () => {
    const { page, handlers, onClose } = setup();
    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50 }));
    handlers.onPointerMove(pointer({ clientX: 10, clientY: 100 }));
    expect(page.classList.contains("is-swiping")).toBe(false);

    // The drag is gone; release and further moves do nothing.
    handlers.onPointerMove(pointer({ clientX: 300, clientY: 50 }));
    handlers.onPointerUp(pointer({ clientX: 300, clientY: 50 }));
    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS); });
    expect(onClose).not.toHaveBeenCalled();
    expect(page.style.transform).toBe("");
  });

  it("ignores events for another pointer or without a drag", () => {
    const { page, handlers, onClose } = setup();
    handlers.onPointerMove(pointer({ clientX: 50, clientY: 50 }));
    handlers.onPointerUp(pointer({ clientX: 50, clientY: 50 }));
    handlers.onPointerDown(pointer({ pointerId: 2, clientX: 5, clientY: 50 }));
    handlers.onPointerMove(pointer({ pointerId: 3, clientX: 300, clientY: 50 }));
    expect(page.classList.contains("is-swiping")).toBe(false);

    // A second pointer releasing does not end the active drag.
    handlers.onPointerMove(pointer({ pointerId: 2, clientX: 300, clientY: 50 }));
    handlers.onPointerUp(pointer({ pointerId: 3, clientX: 300, clientY: 50 }));
    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS); });
    expect(onClose).not.toHaveBeenCalled();
    handlers.onPointerUp(pointer({ pointerId: 2, clientX: 300, clientY: 50 }));
    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes cleanly when the page element disappears before the settle ends", () => {
    const { result, page, handlers, onClose } = setup();
    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50 }));
    handlers.onPointerMove(pointer({ clientX: 300, clientY: 50 }));
    handlers.onPointerUp(pointer({ clientX: 300, clientY: 50 }));
    // The ref can go away while the settle animation is still pending.
    result.current.pageRef.current = null;
    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS); });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(page.classList.contains("is-swiping")).toBe(false);
  });

  it("springs back when released before half the width", () => {
    const { page, handlers, onClose } = setup();
    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50 }));
    handlers.onPointerMove(pointer({ clientX: 100, clientY: 50 }));
    handlers.onPointerUp(pointer({ clientX: 100, clientY: 50 }));

    expect(page.classList.contains("is-swiping")).toBe(false);
    expect(page.style.transform).toBe("");
    expect(page.style.transition).toContain(`${SWIPE_SETTLE_MS}ms`);

    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS); });
    expect(page.style.transition).toBe("");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes when released past half the width and resets styles", () => {
    const { page, handlers, onClose } = setup();
    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50 }));
    handlers.onPointerMove(pointer({ clientX: 300, clientY: 50 }));
    handlers.onPointerUp(pointer({ clientX: 300, clientY: 50 }));

    expect(page.style.transform).toBe("translate3d(100%, 0, 0)");
    expect(onClose).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS); });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(page.style.transform).toBe("");
    expect(page.style.transition).toBe("");
    expect(page.classList.contains("is-swiping")).toBe(false);
  });

  it("never closes on pointer cancel even past half the width", () => {
    const { page, handlers, onClose } = setup();
    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50 }));
    handlers.onPointerMove(pointer({ clientX: 300, clientY: 50 }));
    handlers.onPointerCancel(pointer({ type: "pointercancel", clientX: 300, clientY: 50 }));

    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS); });
    expect(onClose).not.toHaveBeenCalled();
    expect(page.style.transform).toBe("");
  });

  it("closes at once when reduced motion is requested", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    const { page, handlers, onClose } = setup();

    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50 }));
    handlers.onPointerMove(pointer({ clientX: 300, clientY: 50 }));
    handlers.onPointerUp(pointer({ clientX: 300, clientY: 50 }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(page.classList.contains("is-swiping")).toBe(false);
    expect(page.style.transform).toBe("");

    onClose.mockClear();
    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50 }));
    handlers.onPointerMove(pointer({ clientX: 30, clientY: 50 }));
    handlers.onPointerUp(pointer({ clientX: 30, clientY: 50 }));
    expect(onClose).not.toHaveBeenCalled();
    expect(page.style.transform).toBe("");
  });

  it("falls back to the window width when the page reports zero width", () => {
    vi.stubGlobal("innerWidth", 100);
    const onClose = vi.fn();
    const { page, handlers } = setup(onClose, 0);

    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50 }));
    handlers.onPointerMove(pointer({ clientX: 80, clientY: 50 }));
    handlers.onPointerUp(pointer({ clientX: 80, clientY: 50 }));
    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS); });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(page.style.transform).toBe("");
  });

  it("uses width 1 when both the page width and window width are zero", () => {
    vi.stubGlobal("innerWidth", 0);
    const onClose = vi.fn();
    const { page, handlers } = setup(onClose, 0);

    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50 }));
    handlers.onPointerMove(pointer({ clientX: 20, clientY: 50 }));
    handlers.onPointerUp(pointer({ clientX: 20, clientY: 50 }));
    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS); });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(page.style.transform).toBe("");
  });

  it("handles a missing page element and a missing close callback", () => {
    const hook = renderHook(() => useSwipeClose(undefined as unknown as () => void));
    const handlers = hook.result.current.swipeHandlers;

    // With no page element, moves and releases return early.
    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50 }));
    handlers.onPointerMove(pointer({ clientX: 300, clientY: 50 }));
    handlers.onPointerUp(pointer({ clientX: 300, clientY: 50 }));
    expect(hook.result.current.pageRef.current).toBeNull();

    const page = document.createElement("div");
    Object.defineProperty(page, "clientWidth", { value: 400, configurable: true });
    document.body.append(page);
    hook.result.current.pageRef.current = page;

    // A press released without moving returns early and leaves the page alone.
    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50 }));
    handlers.onPointerUp(pointer({ clientX: 5, clientY: 50 }));
    expect(page.classList.contains("is-swiping")).toBe(false);
    expect(page.style.transform).toBe("");

    // A normal swipe past half with no onClose callback still resets cleanly.
    handlers.onPointerDown(pointer({ clientX: 5, clientY: 50 }));
    handlers.onPointerMove(pointer({ clientX: 300, clientY: 50 }));
    handlers.onPointerUp(pointer({ clientX: 300, clientY: 50 }));
    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS); });
    expect(page.style.transform).toBe("");
    expect(page.classList.contains("is-swiping")).toBe(false);
  });
});
