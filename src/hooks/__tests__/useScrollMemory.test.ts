import { act,renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useScrollMemory } from "../useScrollMemory";

describe("useScrollMemory (part 1)", () => {
beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
});

describe("batch 1 hooks", () => {
it("useScrollMemory does nothing without a scroll container", () => {
    expect(() => renderHook(() => useScrollMemory("batch1"))).not.toThrow();
    expect(document.querySelector(".app-main")).toBeNull();
  });
  });
});

describe("useScrollMemory (part 2)", () => {
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("simple hooks", () => {
it("remembers the scroll offset across remounts", () => {
    let rafQueue: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      rafQueue.push(cb);
      return rafQueue.length;
    }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const main = document.createElement("div");
    main.className = "app-main";
    document.body.appendChild(main);
    let scrollTopValue = 120;
    Object.defineProperty(main, "scrollTop", {
      get: () => scrollTopValue,
      set: (value: number) => { scrollTopValue = value; },
      configurable: true,
    });
    const one = renderHook(() => useScrollMemory("journal"));
    const runRaf = () => {
      const queue = rafQueue;
      rafQueue = [];
      queue.forEach((cb) => cb(0));
    };
    runRaf();
    main.scrollTop = 120;
    act(() => main.dispatchEvent(new Event("scroll")));
    one.unmount();
    main.scrollTop = 0;
    renderHook(() => useScrollMemory("journal"));
    runRaf();
    expect(main.scrollTop).toBe(120);
  });
  });
});
