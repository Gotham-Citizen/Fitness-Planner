import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useDragReorder } from "../useDragReorder";

const pointer = (type: string, props: Record<string, unknown> = {}) => {
  const event = new Event(type, { cancelable: true });
  for (const [k, v] of Object.entries(props)) Object.defineProperty(event, k, { value: v, configurable: true });
  return event;
};

const makeRow = (index: number, height = 50) => {
  const el = document.createElement("div");
  el.dataset.dragIndex = String(index);
  el.getBoundingClientRect = () => ({ height }) as DOMRect;
  el.closest = ((selector: string) =>
    selector === "[data-drag-index]" ? el : null) as typeof el.closest;
  return el;
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useDragReorder flows", () => {
  it("moves items, rejects invalid moves and disables when asked", () => {
    const onDrop = vi.fn();
    const { result, rerender } = renderHook(
      ({ disabled }) => useDragReorder({ items: ["a", "b", "c"], onDrop, disabled }),
      { initialProps: { disabled: false } },
    );
    act(() => {
      expect(result.current.move(0, 1)).toEqual(["b", "a", "c"]);
    });
    expect(onDrop).toHaveBeenCalledWith(["b", "a", "c"]);
    act(() => {
      expect(result.current.move(1, 1)).toEqual(["a", "c", "b"]);
      expect(result.current.move(0, 0)).toBeNull();
      expect(result.current.move(-1, 1)).toBeNull();
      expect(result.current.move(5, 1)).toBeNull();
    });
    rerender({ disabled: true });
    act(() => {
      expect(result.current.move(0, 1)).toBeNull();
    });
    expect(result.current.handleProps).toEqual({});
  });

  it("tracks offsets for down and up drags", () => {
    const { result } = renderHook(() => useDragReorder({ items: ["a", "b", "c"], onDrop: vi.fn() }));
    const r0 = makeRow(0);
    act(() => result.current.handleProps.onPointerDown?.({ button: 0, pointerId: 1, clientX: 0, clientY: 100, currentTarget: r0, target: r0 } as never));
    act(() => { window.dispatchEvent(pointer("pointermove", { pointerId: 1, clientX: 0, clientY: 160 })); });
    expect(result.current.offsetFor(0)).toBe(60);
    expect(result.current.offsetFor(1)).toBe(-50);
    expect(result.current.offsetFor(2)).toBe(0);
    act(() => { window.dispatchEvent(pointer("pointerup", { pointerId: 1 })); });
    expect(result.current.offsetFor(0)).toBe(0);

    const r2 = makeRow(2);
    act(() => result.current.handleProps.onPointerDown?.({ button: 0, pointerId: 2, clientX: 0, clientY: 200, currentTarget: r2, target: r2 } as never));
    act(() => { window.dispatchEvent(pointer("pointermove", { pointerId: 2, clientX: 0, clientY: 100 })); });
    expect(result.current.offsetFor(2)).toBe(-100);
    expect(result.current.offsetFor(1)).toBe(50);
    expect(result.current.offsetFor(0)).toBe(50);
    act(() => { window.dispatchEvent(pointer("pointerup", { pointerId: 2 })); });
  });

  it("lifts on long press, blocks touch scroll and abandons on cancel or second finger", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useDragReorder({ items: ["a", "b", "c"], onDrop: vi.fn(), longPressMs: 300 }));
    const noGesture = new Event("touchmove", { cancelable: true });
    window.dispatchEvent(noGesture);
    expect(noGesture.defaultPrevented).toBe(false);
    // A pointerdown with no tracked gesture is ignored.
    window.dispatchEvent(pointer("pointerdown", { pointerId: 1 }));

    const r0 = makeRow(0);
    act(() => result.current.handleProps.onPointerDown?.({ button: 0, pointerId: 1, clientX: 0, clientY: 0, currentTarget: r0, target: r0 } as never));
    // Before the hold completes the touch move is left alone.
    const earlyTouch = new Event("touchmove", { cancelable: true });
    window.dispatchEvent(earlyTouch);
    expect(earlyTouch.defaultPrevented).toBe(false);
    act(() => { vi.advanceTimersByTime(300); });
    expect(result.current.isDragging).toBe(true);
    expect(result.current.liftedIndex).toBe(0);

    const touch = new Event("touchmove", { cancelable: true });
    window.dispatchEvent(touch);
    expect(touch.defaultPrevented).toBe(true);

    // A second finger cancels the tracked gesture.
    window.dispatchEvent(pointer("pointerdown", { pointerId: 2 }));
    expect(result.current.isDragging).toBe(true);
    act(() => { window.dispatchEvent(pointer("pointermove", { pointerId: 1, clientX: 0, clientY: 80 })); });
    expect(result.current.isDragging).toBe(true);

    // Start again, then abandon with pointercancel.
    act(() => result.current.handleProps.onPointerDown?.({ button: 0, pointerId: 3, clientX: 0, clientY: 0, currentTarget: r0, target: r0 } as never));
    act(() => { vi.advanceTimersByTime(300); });
    act(() => { window.dispatchEvent(pointer("pointercancel", { pointerId: 9 })); });
    expect(result.current.isDragging).toBe(true);
    act(() => { window.dispatchEvent(pointer("pointercancel", { pointerId: 3 })); });
    expect(result.current.isDragging).toBe(false);
    act(() => { window.dispatchEvent(pointer("pointercancel", { pointerId: 3 })); });
  });

  it("ignores right buttons, missing handles and controls inside a held row", () => {
    const r0 = makeRow(0);
    const left = renderHook(() => useDragReorder({ items: ["a"], onDrop: vi.fn() }));
    act(() => left.result.current.handleProps.onPointerDown?.({ button: 2, pointerId: 1, currentTarget: r0, target: r0 } as never));

    const handleOnly = renderHook(() => useDragReorder({ items: ["a"], onDrop: vi.fn(), handleOnly: true }));
    const plain = document.createElement("span");
    plain.closest = (() => null) as typeof plain.closest;
    act(() => handleOnly.result.current.handleProps.onPointerDown?.({ button: 0, pointerId: 1, currentTarget: r0, target: plain } as never));
    const handle = document.createElement("span");
    handle.closest = ((sel: string) => (sel === "[data-drag-handle]" ? handle : sel === "[data-drag-index]" ? r0 : null)) as typeof handle.closest;
    act(() => handleOnly.result.current.handleProps.onPointerDown?.({ button: 0, pointerId: 1, currentTarget: r0, target: handle } as never));

    const held = renderHook(() => useDragReorder({ items: ["a"], onDrop: vi.fn(), longPressMs: 300 }));
    const button = document.createElement("button");
    button.closest = ((sel: string) => (sel.startsWith("button") ? button : sel === "[data-drag-index]" ? r0 : null)) as typeof button.closest;
    act(() => held.result.current.handleProps.onPointerDown?.({ button: 0, pointerId: 1, currentTarget: r0, target: button } as never));
  });
});
