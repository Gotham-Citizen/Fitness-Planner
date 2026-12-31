import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useDialogMotion } from "../useDialogMotion";

import "../../utils/i18n";

describe("useDialogMotion (part 1)", () => {
beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useDialogMotion branches", () => {
it("ignores a second close, cancels pending frames on unmount and skips reverting after unmount", () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    let rafCb: FrameRequestCallback | null = null;
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((cb: FrameRequestCallback) => {
        rafCb = cb;
        return 7;
      }),
    );
    vi.stubGlobal("cancelAnimationFrame", cancel);
    const after = vi.fn();
    const { result, unmount } = renderHook(() => useDialogMotion());

    act(() => {
      result.current.closeWith(after);
      result.current.closeWith(after);
    });
    expect(result.current.closing).toBe(true);
    expect(after).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(180);
    });
    expect(after).toHaveBeenCalledTimes(1);
    expect(rafCb).not.toBeNull();

    unmount();
    expect(cancel).toHaveBeenCalledWith(7);
    act(() => {
      rafCb?.(0);
    });
    expect(result.current.closing).toBe(true);
  });

it("clears a pending close timeout on unmount", () => {
    vi.useFakeTimers();
    const after = vi.fn();
    const { result, unmount } = renderHook(() => useDialogMotion());
    act(() => {
      result.current.closeWith(after);
    });
    unmount();
    act(() => {
      vi.advanceTimersByTime(180);
    });
    expect(after).not.toHaveBeenCalled();
  });
  });
});

describe("useDialogMotion (part 2)", () => {
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useDialogMotion focused branches", () => {
it("calls the callback at once when reduced motion is requested", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    const after = vi.fn();
    const { result } = renderHook(() => useDialogMotion());
    act(() => result.current.closeWith(after));
    expect(after).toHaveBeenCalledTimes(1);
    expect(result.current.closing).toBe(false);
  });

it("handles a close without a callback and reverts while still mounted", () => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    let rafCb: FrameRequestCallback | null = null;
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((cb: FrameRequestCallback) => {
        rafCb = cb;
        return 3;
      }),
    );
    const { result } = renderHook(() => useDialogMotion());
    act(() => result.current.closeWith());
    expect(result.current.closing).toBe(true);
    act(() => {
      vi.advanceTimersByTime(180);
    });
    expect(rafCb).not.toBeNull();
    act(() => {
      rafCb?.(0);
    });
    expect(result.current.closing).toBe(false);
  });
  });
});
