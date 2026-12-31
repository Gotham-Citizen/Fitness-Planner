import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useDragReorder } from "../useDragReorder";

import i18n from "../../utils/i18n";

vi.mock("../../components/atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
  HoldToDeleteButton: ({
    onConfirm,
    disabled,
    children,
  }: {
    onConfirm?: () => unknown;
    disabled?: boolean;
    children?: React.ReactNode;
  }) => (
    <button type="button" disabled={disabled} onClick={() => { void onConfirm?.(); }}>
      {children}
    </button>
  ),
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    media: "",
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (i18n.language !== "en") await i18n.changeLanguage("en");
});

describe("useDragReorder extra branches", () => {
it("covers guards, tiny moves, same-slot drag, upward drag and commit null", () => {
    vi.useFakeTimers();
    const onDrop = vi.fn();
    const empty = renderHook(() => useDragReorder({ items: undefined as never, onDrop }));
    expect(empty.result.current.move(0, 1)).toBeNull();
    empty.unmount();

    const items = ["a", "b", "c"];
    const row = (index: number, height = 50) => {
      const el = document.createElement("div");
      el.dataset.dragIndex = String(index);
      el.getBoundingClientRect = () => ({ height }) as DOMRect;
      return el;
    };
    const pointer = (type: string, props: Record<string, unknown> = {}) => {
      const event = new Event(type, { cancelable: true });
      for (const [k, v] of Object.entries(props)) Object.defineProperty(event, k, { value: v, configurable: true });
      return event;
    };
    const { result } = renderHook(() => useDragReorder({ items, onDrop }));
    const start = (props: Record<string, unknown>) => {
      act(() => { result.current.handleProps.onPointerDown?.(props as never); });
    };
    const noRow = document.createElement("span");
    noRow.closest = () => null;
    start({ button: 0, pointerId: 1, clientY: 100, currentTarget: noRow, target: noRow });

    const badRow = row(9);
    badRow.closest = (s: string) => (s === "[data-drag-index]" ? badRow : null);
    start({ button: 0, pointerId: 1, clientY: 100, currentTarget: badRow, target: badRow });

    const r0 = row(0);
    r0.closest = (s: string) => (s === "[data-drag-index]" ? r0 : null);
    start({ button: 0, pointerId: 2, clientX: 0, clientY: 100, currentTarget: r0, target: r0 });
    act(() => { window.dispatchEvent(pointer("pointermove", { pointerId: 2, clientX: 2, clientY: 102 })); });
    act(() => { window.dispatchEvent(pointer("pointermove", { pointerId: 2, clientX: 0, clientY: 110 })); });
    expect(result.current.isDragging).toBe(true);
    expect(result.current.offsetFor(0)).toBe(10);
    expect(result.current.offsetFor(1)).toBe(0);
    act(() => { window.dispatchEvent(pointer("pointerup", { pointerId: 99 })); });
    expect(onDrop).not.toHaveBeenCalled();
    act(() => { window.dispatchEvent(pointer("pointerup", { pointerId: 2 })); });
    expect(onDrop).not.toHaveBeenCalled();

    const r2 = row(2);
    r2.closest = (s: string) => (s === "[data-drag-index]" ? r2 : null);
    start({ button: 0, pointerId: 3, clientX: 0, clientY: 200, currentTarget: r2, target: r2 });
    act(() => {
      window.dispatchEvent(pointer("pointermove", { pointerId: 3, clientX: 0, clientY: 100 }));
      window.dispatchEvent(pointer("pointerup", { pointerId: 3 }));
    });
    expect(onDrop).toHaveBeenLastCalledWith(["c", "a", "b"]);

    const zero = row(0, 0);
    zero.closest = (s: string) => (s === "[data-drag-index]" ? zero : null);
    start({ button: 0, pointerId: 4, clientY: 0, currentTarget: zero, target: zero });
    act(() => { window.dispatchEvent(pointer("pointermove", { pointerId: 4, clientY: 60 })); });

    act(() => { window.dispatchEvent(pointer("pointerup", { pointerId: 5 })); });

    const longHook = renderHook(() => useDragReorder({ items, longPressMs: 300, onDrop }));
    const lr = row(0);
    lr.closest = (s: string) => (s === "[data-drag-index]" ? lr : null);
    const lt = document.createElement("span");
    lt.closest = () => null;
    act(() => {
      longHook.result.current.handleProps.onPointerDown?.({
        button: 0, pointerId: 1, clientX: 0, clientY: 0, currentTarget: lr, target: lt,
      } as never);
    });
    act(() => { window.dispatchEvent(pointer("pointermove", { pointerId: 1, clientX: 0, clientY: 60 })); });
    expect(longHook.result.current.isDragging).toBe(false);
    vi.useRealTimers();
  });

it("covers tap releases, held moves, non-cancelable touch and same-pointer capture", () => {
    vi.useFakeTimers();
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

    const tapDrop = vi.fn();
    const tap = renderHook(() => useDragReorder({ items: ["a", "b"], onDrop: tapDrop }));
    const tapRow = makeRow(0);
    act(() => {
      tap.result.current.handleProps.onPointerDown?.({
        button: 0, pointerId: 10, clientX: 0, clientY: 0, currentTarget: tapRow, target: tapRow,
      } as never);
    });
    act(() => { window.dispatchEvent(pointer("pointerup", { pointerId: 10 })); });
    expect(tapDrop).not.toHaveBeenCalled();
    expect(tap.result.current.isDragging).toBe(false);
    tap.unmount();

    const onDrop = vi.fn();
    const held = renderHook(() => useDragReorder({ items: ["a", "b"], onDrop, longPressMs: 300 }));
    const row = makeRow(0);
    act(() => {
      held.result.current.handleProps.onPointerDown?.({
        button: 0, pointerId: 1, clientX: 0, clientY: 0, currentTarget: row, target: row,
      } as never);
    });
    act(() => { vi.advanceTimersByTime(300); });
    expect(held.result.current.isDragging).toBe(true);
    act(() => { window.dispatchEvent(pointer("pointerdown", { pointerId: 1 })); });
    expect(held.result.current.isDragging).toBe(true);
    const touch = new Event("touchmove", { cancelable: false });
    window.dispatchEvent(touch);
    expect(touch.defaultPrevented).toBe(false);
    act(() => { window.dispatchEvent(pointer("pointermove", { pointerId: 1, clientX: 0, clientY: 60 })); });
    expect(held.result.current.isDragging).toBe(true);
    act(() => { window.dispatchEvent(pointer("pointerup", { pointerId: 1 })); });
    expect(onDrop).toHaveBeenCalledWith(["b", "a"]);
    vi.useRealTimers();
  });
  });
