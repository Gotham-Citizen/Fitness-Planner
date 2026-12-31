import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useInView } from "../useInView";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("simple hooks", () => {
it("marks an observed element as in view", () => {
    let trigger: ((entries: IntersectionObserverEntry[]) => void) | null = null;
    const disconnect = vi.fn();
    const observe = vi.fn();
     
    vi.stubGlobal("IntersectionObserver", class {
      // eslint-disable-next-line no-restricted-syntax
      constructor(cb: (entries: IntersectionObserverEntry[]) => void) {
        trigger = cb;
      }
      observe = observe;
      disconnect = disconnect;
      unobserve = vi.fn();
      takeRecords = vi.fn(() => []);
      root = null;
      rootMargin = "";
      thresholds = [];
    });
    const el = document.createElement("div");
    document.body.appendChild(el);
    const { result, rerender } = renderHook(
      ({ threshold }) => useInView({ threshold, rootMargin: "10px" }),
      { initialProps: { threshold: 0.25 } },
    );
    result.current[0].current = el;
    rerender({ threshold: 0.5 });
    expect(result.current[1]).toBe(false);
    expect(observe).toHaveBeenCalledWith(el);
    act(() => trigger?.([{ isIntersecting: false } as IntersectionObserverEntry]));
    expect(result.current[1]).toBe(false);
    act(() => trigger?.([{ isIntersecting: true } as IntersectionObserverEntry]));
    expect(result.current[1]).toBe(true);
    expect(disconnect).toHaveBeenCalled();
  });

it("starts in view when IntersectionObserver is missing", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { result } = renderHook(() => useInView());
    expect(result.current[1]).toBe(true);
  });
  });
