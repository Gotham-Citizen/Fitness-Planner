import { act,renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useCountUp } from "../useCountUp";

describe("useCountUp (part 1)", () => {
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useCountUp non-finite inputs", () => {
it("settles non-finite targets and floors at zero", () => {
    const { result, unmount } = renderHook(() =>
      useCountUp(Number.NaN, { duration: 0, from: Number.POSITIVE_INFINITY }),
    );
    expect(result.current).toBe(0);
    unmount();
  });
  });
});

describe("useCountUp (part 2)", () => {
const makeMatchMedia = (matches: boolean) => {
  const listeners: ((e: MediaQueryListEvent) => void)[] = [];
  const mql = {
    matches,
    media: "",
    addEventListener: vi.fn((_: string, cb: (e: MediaQueryListEvent) => void) => listeners.push(cb)),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
    onchange: null,
  };
  const matchMedia = vi.fn(() => mql);
  vi.stubGlobal("matchMedia", matchMedia);
  return { matchMedia, mql, listeners };
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("simple hooks", () => {
it("counts up to the target", () => {
    vi.useFakeTimers();
    makeMatchMedia(true);
    const { result: reduced } = renderHook(() => useCountUp(50, { duration: 100 }));
    act(() => vi.advanceTimersByTime(1));
    expect(reduced.current).toBe(50);

    const { result: held } = renderHook(() => useCountUp(50, { start: false }));
    expect(held.current).toBe(0);

    makeMatchMedia(false);
    let frame = 0;
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      frame += 1;
      window.setTimeout(() => cb(frame * 100), 0);
      return frame;
    }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const { result } = renderHook(() => useCountUp(100, { duration: 100, from: 10 }));
    act(() => vi.advanceTimersByTime(100));
    expect(result.current).toBeGreaterThanOrEqual(10);
  });
  });
});
