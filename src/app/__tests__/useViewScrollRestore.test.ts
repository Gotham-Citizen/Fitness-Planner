import { act, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useViewScrollRestore } from "../useViewScrollRestore";

import "../../utils/i18n";

const media = (matches = false) => ({
  matches,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => media()));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useViewScrollRestore", () => {
it("remembers and restores the app-main scroll offset per view", () => {
    const main = document.createElement("div");
    main.className = "app-main";
    Object.defineProperty(main, "scrollTop", { value: 0, writable: true, configurable: true });
    document.body.appendChild(main);

    const { rerender } = renderHook(({ viewKey }) => useViewScrollRestore(viewKey), {
      initialProps: { viewKey: "home" },
    });
    main.scrollTop = 240;
    act(() => {
      main.dispatchEvent(new Event("scroll", { bubbles: false }));
    });
    rerender({ viewKey: "journal" });
    expect(main.scrollTop).toBe(0);

    rerender({ viewKey: "home" });
    expect(main.scrollTop).toBe(240);

    const other = document.createElement("div");
    other.scrollTop = 500;
    document.body.appendChild(other);
    fireEvent.scroll(other);
    rerender({ viewKey: "journal" });
    expect(main.scrollTop).toBe(0);
    main.remove();
    other.remove();
  });

it("restores zero when no template scroll container exists", () => {
    const { rerender } = renderHook(({ viewKey }) => useViewScrollRestore(viewKey), {
      initialProps: { viewKey: "home" },
    });
    rerender({ viewKey: "workouts" });
    expect(document.querySelector(".app-main")).toBeNull();
  });
  });
