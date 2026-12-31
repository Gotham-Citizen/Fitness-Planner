import { act, renderHook } from "@testing-library/react";
import type {  MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CLICK_GUARD_MS, SWIPE_DIM, SWIPE_SETTLE_MS } from "../atoms/PagePush/pagePushModel";
import { usePageSwipeBack } from "../atoms/PagePush/usePageSwipeBack";

describe("usePageSwipeBack (part 1)", () => {
const pointer = (init: Partial<ReactPointerEvent<HTMLDivElement>> = {}) =>
  ({
    type: "pointermove",
    button: 0,
    pointerId: 1,
    clientX: 0,
    clientY: 0,
    ...init,
  }) as unknown as ReactPointerEvent<HTMLDivElement>;

type SetupOptions = {
  canGoBack?: boolean;
  withSnapshot?: boolean;
  withEnter?: boolean;
  width?: number;
  reduced?: boolean;
};

const setup = ({
  canGoBack = true,
  withSnapshot = true,
  withEnter = true,
  width = 400,
  reduced = false,
}: SetupOptions = {}) => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: reduced })));
  const root = document.createElement("div");
  if (withEnter) {
    const enter = document.createElement("div");
    enter.className = "page-push-enter";
    root.appendChild(enter);
  }
  Object.defineProperty(root, "clientWidth", { value: width, configurable: true });
  document.body.appendChild(root);

  const snapshots = new Map<string, Element>();
  if (withSnapshot) {
    const snapshot = document.createElement("div");
    snapshot.innerHTML = "<p>Previous</p>";
    snapshots.set("page-b", snapshot);
  }
  const rootRef = { current: root as HTMLDivElement | null };
  const snapshotsRef = { current: snapshots };
  const instantAtRef = { current: 0 };
  const onBack = vi.fn();
  const hook = renderHook(() =>
    usePageSwipeBack({ rootRef, pageKey: "page-b", canGoBack, onBack, snapshotsRef, instantAtRef }),
  );
  const enter = () => root.querySelector<HTMLElement>(":scope > .page-push-enter");
  const back = () => root.querySelector<HTMLElement>(":scope > .page-push-back");
  return { ...hook, root, rootRef, instantAtRef, onBack, enter, back };
};

const drag = (
  handlers: ReturnType<typeof setup>["result"]["current"],
  fromX: number,
  toX: number,
  fromY = 50,
  toY = 50,
) => {
  handlers.handlePointerDown(pointer({ type: "pointerdown", clientX: fromX, clientY: fromY }));
  handlers.handlePointerMove(pointer({ clientX: toX, clientY: toY }));
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("innerWidth", 1000);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("usePageSwipeBack", () => {
  it("ignores presses that are disabled, right-click, outside the edge, or lack a snapshot", () => {
    const disabled = setup({ canGoBack: false });
    drag(disabled.result.current, 5, 300);
    expect(disabled.root.classList.contains("is-swiping")).toBe(false);

    const noSnapshot = setup({ withSnapshot: false });
    drag(noSnapshot.result.current, 5, 300);
    expect(noSnapshot.root.classList.contains("is-swiping")).toBe(false);

    const { root, result } = setup();
    result.current.handlePointerDown(pointer({ type: "pointerdown", button: 2, clientX: 5 }));
    result.current.handlePointerMove(pointer({ clientX: 300 }));
    expect(root.classList.contains("is-swiping")).toBe(false);

    result.current.handlePointerDown(pointer({ type: "pointerdown", clientX: 100 }));
    result.current.handlePointerMove(pointer({ clientX: 300 }));
    expect(root.classList.contains("is-swiping")).toBe(false);

    // A second pointer while a gesture is already tracked is ignored.
    result.current.handlePointerDown(pointer({ type: "pointerdown", pointerId: 1, clientX: 5 }));
    result.current.handlePointerDown(pointer({ type: "pointerdown", pointerId: 2, clientX: 6 }));
    result.current.handlePointerMove(pointer({ pointerId: 2, clientX: 300 }));
    expect(root.classList.contains("is-swiping")).toBe(false);
    result.current.handlePointerMove(pointer({ pointerId: 1, clientX: 80 }));
    expect(root.classList.contains("is-swiping")).toBe(true);
  });

  it("blocks touch scrolling only while the swipe is active", () => {
    const { root, result } = setup();
    const touch = () => new TouchEvent("touchmove", { bubbles: true, cancelable: true });

    result.current.handlePointerDown(pointer({ type: "pointerdown", clientX: 5, clientY: 50 }));
    const beforeActive = touch();
    root.dispatchEvent(beforeActive);
    expect(beforeActive.defaultPrevented).toBe(false);

    result.current.handlePointerMove(pointer({ clientX: 80, clientY: 50 }));
    const whileActive = touch();
    root.dispatchEvent(whileActive);
    expect(whileActive.defaultPrevented).toBe(true);

    result.current.handlePointerEnd(pointer({ type: "pointerup", clientX: 80, clientY: 50 }));
    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS + 1); });
    const afterSettle = touch();
    root.dispatchEvent(afterSettle);
    expect(afterSettle.defaultPrevented).toBe(false);
  });

  it("tracks horizontal moves, clamps at zero and cancels vertical scrolls", () => {
    const { root, result, back, enter } = setup();
    result.current.handlePointerDown(pointer({ type: "pointerdown", clientX: 5, clientY: 50 }));
    // Below the start threshold does nothing.
    result.current.handlePointerMove(pointer({ clientX: 9, clientY: 50 }));
    expect(root.classList.contains("is-swiping")).toBe(false);

    // A mostly vertical move cancels the gesture instead of starting it.
    result.current.handlePointerMove(pointer({ clientX: 10, clientY: 100 }));
    result.current.handlePointerMove(pointer({ clientX: 300, clientY: 50 }));
    expect(root.classList.contains("is-swiping")).toBe(false);

    result.current.handlePointerDown(pointer({ type: "pointerdown", clientX: 5, clientY: 50 }));
    result.current.handlePointerMove(pointer({ clientX: 80, clientY: 50 }));
    expect(root.classList.contains("is-swiping")).toBe(true);
    expect(enter()?.style.transform).toBe("translate3d(75px, 0, 0)");
    expect(back()).not.toBeNull();
    // Parallax eases toward zero as the drag approaches the full width.
    expect(back()?.style.transform).toBe("translate3d(-48.75px, 0, 0)");

    // A second move while active updates the preview and parallax progress.
    result.current.handlePointerMove(pointer({ clientX: 205, clientY: 50 }));
    expect(enter()?.style.transform).toBe("translate3d(200px, 0, 0)");
    const dim = back()?.querySelector<HTMLElement>(".page-push-back-dim");
    expect(dim?.style.opacity).toBe(String(SWIPE_DIM * 0.5));

    // Moving left of the start point clamps to zero.
    result.current.handlePointerMove(pointer({ clientX: 0, clientY: 50 }));
    expect(enter()?.style.transform).toBe("translate3d(0px, 0, 0)");
    expect(dim?.style.opacity).toBe(String(SWIPE_DIM));
  });

  it("uses the window width when the root reports zero width", () => {
    vi.stubGlobal("innerWidth", 200);
    const { rootRef, result, onBack } = setup({ width: 0 });
    drag(result.current, 5, 155);
    const enter = rootRef.current?.querySelector<HTMLElement>(":scope > .page-push-enter");
    expect(enter?.style.transform).toBe("translate3d(150px, 0, 0)");
    result.current.handlePointerEnd(pointer({ type: "pointerup", clientX: 155, clientY: 50 }));
    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS + 1); });
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("ignores foreign pointers and releases an inactive press cleanly", () => {
    const { root, result } = setup();
    result.current.handlePointerMove(pointer({ clientX: 80 }));
    result.current.handlePointerEnd(pointer({ type: "pointerup", clientX: 80 }));

    result.current.handlePointerDown(pointer({ type: "pointerdown", pointerId: 1, clientX: 5 }));
    result.current.handlePointerEnd(pointer({ type: "pointerup", pointerId: 2, clientX: 5 }));
    result.current.handlePointerMove(pointer({ pointerId: 2, clientX: 80 }));
    expect(root.classList.contains("is-swiping")).toBe(false);

    // Releasing an inactive press drops the gesture without creating a layer.
    result.current.handlePointerEnd(pointer({ type: "pointerup", pointerId: 1, clientX: 5 }));
    result.current.handlePointerMove(pointer({ pointerId: 1, clientX: 80 }));
    expect(root.classList.contains("is-swiping")).toBe(false);
  });

  it("calls onBack after settling past half the width and clears the preview", () => {
    const { root, result, onBack, instantAtRef, back } = setup();
    drag(result.current, 5, 305);
    expect(root.classList.contains("is-swiping")).toBe(true);

    result.current.handlePointerEnd(pointer({ type: "pointerup", clientX: 305, clientY: 50 }));
    expect(onBack).not.toHaveBeenCalled();
    expect(instantAtRef.current).toBe(0);

    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS); });
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(instantAtRef.current).toBeGreaterThan(0);

    act(() => { vi.advanceTimersByTime(1); });
    expect(back()).toBeNull();
    expect(root.classList.contains("is-swiping")).toBe(false);
  });

  it("works without an enter layer and springs back on an early or cancelled release", () => {
    const { root, result, onBack, back } = setup({ withEnter: false });
    drag(result.current, 5, 100);
    expect(back()).not.toBeNull();

    result.current.handlePointerEnd(pointer({ type: "pointerup", clientX: 100, clientY: 50 }));
    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS + 1); });
    expect(onBack).not.toHaveBeenCalled();
    expect(back()).toBeNull();
    expect(root.classList.contains("is-swiping")).toBe(false);

    // Past half width, but a pointercancel never commits the back navigation.
    drag(result.current, 5, 305);
    result.current.handlePointerEnd(pointer({ type: "pointercancel", clientX: 305, clientY: 50 }));
    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS + 1); });
    expect(onBack).not.toHaveBeenCalled();
    expect(back()).toBeNull();
  });

  it("skips the settle animation when reduced motion is requested", () => {
    const { root, result, onBack, back, enter } = setup({ reduced: true });
    drag(result.current, 5, 305);
    const layer = back();
    expect(layer?.style.transform).not.toBe("");
    expect(enter()?.style.transform).toBe("translate3d(300px, 0, 0)");

    result.current.handlePointerEnd(pointer({ type: "pointerup", clientX: 305, clientY: 50 }));
    expect(enter()?.style.transition).toBe("none");
    expect(layer?.style.transition).toBe("none");
    expect(layer?.querySelector<HTMLElement>(".page-push-back-dim")?.style.transition).toBe("none");

    act(() => { vi.advanceTimersByTime(1); });
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(back()).toBeNull();
    expect(root.classList.contains("is-swiping")).toBe(false);
  });

  it("stops safely when the root disappears during a gesture", () => {
    const { rootRef, result, onBack } = setup();
    result.current.handlePointerDown(pointer({ type: "pointerdown", clientX: 5, clientY: 50 }));
    rootRef.current = null;
    expect(() => result.current.handlePointerMove(pointer({ clientX: 200, clientY: 50 }))).not.toThrow();
    expect(() => result.current.handlePointerEnd(pointer({ type: "pointerup", clientX: 200, clientY: 50 }))).not.toThrow();
    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS + 1); });
    expect(onBack).not.toHaveBeenCalled();
  });

  it("swallows the click that closes a swipe, then lets later clicks through", () => {
    const { result } = setup();
    // Move past the initial guard window so an untouched page keeps its clicks.
    act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 1); });
    const click = () => ({
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    }) as unknown as ReactMouseEvent<HTMLDivElement>;

    const early = click();
    result.current.handleClickCapture(early);
    expect(early.preventDefault).not.toHaveBeenCalled();

    drag(result.current, 5, 305);
    result.current.handlePointerEnd(pointer({ type: "pointerup", clientX: 305, clientY: 50 }));
    act(() => { vi.advanceTimersByTime(SWIPE_SETTLE_MS + 1); });

    // Still inside the guard window: the closing click is swallowed.
    const closing = click();
    result.current.handleClickCapture(closing);
    expect(closing.preventDefault).toHaveBeenCalledTimes(1);
    expect(closing.stopPropagation).toHaveBeenCalledTimes(1);

    // The guard resets after one swallowed click and after the window passes.
    const next = click();
    result.current.handleClickCapture(next);
    expect(next.preventDefault).not.toHaveBeenCalled();

    drag(result.current, 5, 305);
    result.current.handlePointerEnd(pointer({ type: "pointerup", clientX: 305, clientY: 50 }));
    act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 1); });
    const late = click();
    result.current.handleClickCapture(late);
    expect(late.preventDefault).not.toHaveBeenCalled();
  });

  it("cancels an in-flight gesture without touching the DOM", () => {
    const { root, result, back } = setup();
    drag(result.current, 5, 305);
    expect(back()).not.toBeNull();
    result.current.cancelSwipe();
    result.current.handlePointerMove(pointer({ clientX: 380, clientY: 50 }));
    // The gesture is forgotten, so the layer stays as it was until DOM cleanup.
    expect(back()).not.toBeNull();
    act(() => { expect(() => result.current.clearSwipeDom()).not.toThrow(); });
    expect(back()).toBeNull();
    expect(root.classList.contains("is-swiping")).toBe(false);

    // Clearing with no root is a no-op.
    const empty = setup();
    empty.rootRef.current = null;
    expect(() => empty.result.current.clearSwipeDom()).not.toThrow();
  });
});
});

describe("usePageSwipeBack (part 2)", () => {
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("innerWidth", 0);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("usePageSwipeBack branch edges", () => {
  it("uses the last-resort width when both viewport widths are zero", () => {
    const root = document.createElement("div");
    const snapshot = document.createElement("div");
    const rootRef = { current: root };
    const snapped = new Map<string, Element>([["page-b", snapshot]]);
    const instantAtRef = { current: 0 };
    const { result } = renderHook(() =>
      usePageSwipeBack({
        rootRef,
        pageKey: "page-b",
        canGoBack: true,
        onBack: vi.fn(),
        snapshotsRef: { current: snapped },
        instantAtRef,
      }),
    );
    const pointer = (init: Record<string, unknown> = {}) => ({
      type: "pointermove",
      button: 0,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      ...init,
    }) as never;
    result.current.handlePointerDown(pointer({ type: "pointerdown", clientX: 5, clientY: 50 }));
    result.current.handlePointerMove(pointer({ clientX: 300, clientY: 50 }));
    expect(root.querySelector(".page-push-back")).not.toBeNull();
  });
});
});
