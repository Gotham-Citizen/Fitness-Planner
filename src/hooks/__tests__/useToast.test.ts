import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useToast } from "../useToast";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("simple hooks", () => {
it("shows and clears a toast after its timings", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useToast());
    act(() => result.current.showToast(""));
    expect(result.current.toast).toBeNull();
    act(() => result.current.showToast("Saved"));
    expect(result.current.toast?.message).toBe("Saved");
    expect(result.current.toast?.leaving).toBe(false);
    act(() => vi.advanceTimersByTime(1460));
    expect(result.current.toast?.leaving).toBe(true);
    act(() => vi.advanceTimersByTime(200));
    expect(result.current.toast).toBeNull();
  });

it("ignores a late toast leaving update after the toast is cleared", () => {
    const callbacks: Array<() => void> = [];
    vi.spyOn(window, "setTimeout").mockImplementation(((cb: () => void) => {
      callbacks.push(cb);
      return callbacks.length;
    }) as never);
    vi.spyOn(window, "clearTimeout").mockImplementation(() => {});
    const { result } = renderHook(() => useToast());
    act(() => result.current.showToast("Saved"));
    act(() => callbacks[1]());
    expect(result.current.toast).toBeNull();
    act(() => callbacks[0]());
    expect(result.current.toast).toBeNull();
  });
  });
