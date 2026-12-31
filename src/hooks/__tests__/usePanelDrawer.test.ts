import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { usePanelDrawer } from "../usePanelDrawer";

const setupMatchMedia = (initialMatches: boolean) => {
  const listeners: ((event: MediaQueryListEvent) => void)[] = [];
  const mql = {
    matches: initialMatches,
    addEventListener: vi.fn((_: string, listener: (event: MediaQueryListEvent) => void) => listeners.push(listener)),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal("matchMedia", vi.fn(() => mql));
  return { mql, listeners };
};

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

const mocks = vi.hoisted(() => ({
  createExercise: vi.fn(),
  updateExercise: vi.fn(),
  deleteExercise: vi.fn(),
  fetchWorkoutLists: vi.fn(),
}));

vi.mock("../../lib/index", () => ({
  createExercise: (...args: unknown[]) => mocks.createExercise(...args),
  updateExercise: (...args: unknown[]) => mocks.updateExercise(...args),
  deleteExercise: (...args: unknown[]) => mocks.deleteExercise(...args),
  fetchWorkoutLists: (...args: unknown[]) => mocks.fetchWorkoutLists(...args),
}));



describe("usePanelDrawer part 1", () => {
  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
  document.body.style.overflow = "";
  document.body.classList.remove("panel-open");
});

  describe("usePanelDrawer branches", () => {
  it("closes the panel when the viewport grows past 900px", () => {
    const { listeners } = setupMatchMedia(false);
    const { result } = renderHook(() => usePanelDrawer());
    act(() => result.current.open());
    expect(result.current.panelOpen).toBe(true);
    act(() => listeners.forEach((listener) => listener({ matches: true } as MediaQueryListEvent)));
    expect(result.current.panelOpen).toBe(false);
    expect(result.current.isSmall).toBe(true);
  });

  it("uses legacy matchMedia listeners and guards incomplete touch events", () => {
    const addListener = vi.fn();
    const removeListener = vi.fn();
    const mql = { matches: false, addListener, removeListener };
    vi.stubGlobal("matchMedia", vi.fn(() => mql));
    const { result, unmount } = renderHook(() => usePanelDrawer());
    expect(addListener).toHaveBeenCalled();

    act(() => result.current.onTouchEnd({ changedTouches: [{ clientX: 0, clientY: 0 }] } as never));
    act(() => result.current.onTouchStart({ touches: [] } as never));
    act(() => result.current.onTouchStart({ touches: [{ clientX: 0, clientY: 0 }] } as never));
    act(() => result.current.onTouchEnd({ changedTouches: [] } as never));

    act(() => result.current.open());
    act(() => result.current.onTouchStart({ touches: [{ clientX: 0, clientY: 0 }] } as never));
    act(() => result.current.onTouchEnd({ changedTouches: [{ clientX: 20, clientY: 0 }] } as never));
    expect(result.current.panelOpen).toBe(true);
    expect(result.current.drawerOpen).toBe(true);

    unmount();
    expect(removeListener).toHaveBeenCalled();
  });
});
});

describe("usePanelDrawer part 2", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

  describe("simple hooks", () => {
it("opens, closes and swipes the panel drawer", () => {
    const { listeners } = makeMatchMedia(true);
    const { result } = renderHook(() => usePanelDrawer());
    expect(result.current.isSmall).toBe(true);
    act(() => result.current.open());
    expect(result.current.panelOpen).toBe(true);
    expect(result.current.drawerOpen).toBe(true);
    act(() => result.current.collapse());
    expect(result.current.drawerOpen).toBe(false);
    expect(result.current.panelOpen).toBe(true);
    act(() => result.current.close());
    expect(result.current.panelOpen).toBe(false);
    act(() => result.current.open());
    act(() => {
      result.current.onTouchStart({ touches: [{ clientX: 10, clientY: 10 }] } as never);
      result.current.onTouchEnd({ changedTouches: [{ clientX: 100, clientY: 12 }] } as never);
    });
    expect(result.current.panelOpen).toBe(false);
    act(() => listeners.forEach((cb) => cb({ matches: false } as MediaQueryListEvent)));
    expect(result.current.isSmall).toBe(false);
  });
  });
});

describe("usePanelDrawer part 3", () => {
  afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.style.overflow = "";
  document.body.classList.remove("panel-open");
});

  describe("usePanelDrawer edge branches", () => {
it("falls back to addListener on old Safari", () => {
    const mql = { matches: true, addListener: vi.fn(), removeListener: vi.fn() };
    vi.stubGlobal("matchMedia", vi.fn(() => mql));
    const { unmount } = renderHook(() => usePanelDrawer());
    expect(mql.addListener).toHaveBeenCalled();
    unmount();
    expect(mql.removeListener).toHaveBeenCalled();
  });

it("ignores gestures without touch data or with a short swipe", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    const { result } = renderHook(() => usePanelDrawer());
    act(() => result.current.open());

    act(() => result.current.onTouchStart({ touches: [] } as never));
    act(() => result.current.onTouchEnd({ changedTouches: [{ clientX: 200, clientY: 0 }] } as never));
    expect(result.current.panelOpen).toBe(true);

    act(() => {
      result.current.onTouchStart({ touches: [{ clientX: 10, clientY: 10 }] } as never);
      result.current.onTouchEnd({ changedTouches: [] } as never);
    });
    expect(result.current.panelOpen).toBe(true);

    act(() => {
      result.current.onTouchStart({ touches: [{ clientX: 10, clientY: 10 }] } as never);
      result.current.onTouchEnd({ changedTouches: [{ clientX: 40, clientY: 10 }] } as never);
    });
    expect(result.current.panelOpen).toBe(true);
    expect(result.current.drawerOpen).toBe(true);
  });
  });
});
