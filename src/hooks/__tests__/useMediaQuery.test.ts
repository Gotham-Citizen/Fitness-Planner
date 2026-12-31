import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useMediaQuery } from "../useMediaQuery";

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
it("tracks a media query and its change events", () => {
    const { mql, listeners } = makeMatchMedia(true);
    const { result } = renderHook(() => useMediaQuery("(min-width: 600px)"));
    expect(result.current).toBe(true);
    act(() => listeners.forEach((cb) => cb({ matches: false } as MediaQueryListEvent)));
    expect(result.current).toBe(false);
    expect(mql.addEventListener).toHaveBeenCalled();
  });

it("handles the legacy addListener media query path", () => {
    const mql = {
      matches: false,
      addEventListener: undefined,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    };
    vi.stubGlobal("matchMedia", vi.fn(() => mql));
    renderHook(() => useMediaQuery("(max-width: 900px)"));
    expect(mql.addListener).toHaveBeenCalled();
  });
  });
