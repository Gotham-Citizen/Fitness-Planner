import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useLeaveGuard } from "../useLeaveGuard";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("useLeaveGuard flows", () => {
  it("runs the action at once when the guard is inactive", () => {
    const action = vi.fn();
    const { result } = renderHook(() => useLeaveGuard(false, vi.fn()));
    act(() => result.current.requestLeave(action));
    expect(action).toHaveBeenCalledTimes(1);
    expect(result.current.leavePromptOpen).toBe(false);
  });

  it("opens the prompt, stays, and leaves with the requested action", () => {
    const action = vi.fn();
    const { result } = renderHook(() => useLeaveGuard(true, vi.fn()));
    act(() => result.current.requestLeave(action));
    expect(result.current.leavePromptOpen).toBe(true);
    expect(action).not.toHaveBeenCalled();
    act(() => result.current.stay());
    expect(result.current.leavePromptOpen).toBe(false);
    expect(action).not.toHaveBeenCalled();

    act(() => result.current.requestLeave(action));
    act(() => result.current.leave());
    expect(action).toHaveBeenCalledTimes(1);
    expect(result.current.leavePromptOpen).toBe(false);

    // Leaving with nothing pending is safe.
    act(() => result.current.leave());
  });

  it("handles Back, Forward, beforeunload and cleanup", () => {
    const onBrowserBack = vi.fn();
    const forward = vi.spyOn(window.history, "forward").mockImplementation(() => {});
    window.history.replaceState({ keep: 1 }, "", "/");
    const { result, unmount } = renderHook(() => useLeaveGuard(true, onBrowserBack));
    expect(window.history.state).toEqual({ keep: 1, __fitplanLeaveGuard: true });

    // beforeunload is blocked while active.
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);

    // Moving off the sentinel (Back) opens the prompt.
    window.history.replaceState({ page: 1 }, "", "/");
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(result.current.leavePromptOpen).toBe(true);

    // Staying moves forward to the sentinel again.
    act(() => result.current.stay());
    expect(forward).toHaveBeenCalledTimes(1);

    // The restoring popstate is ignored.
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(result.current.leavePromptOpen).toBe(false);

    // Back again, then leave runs the browser-back callback.
    window.history.replaceState({ page: 2 }, "", "/");
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    act(() => result.current.leave());
    expect(onBrowserBack).toHaveBeenCalledTimes(1);

    // Forward back onto the sentinel closes the prompt without reopening it.
    window.history.replaceState({ keep: 2, __fitplanLeaveGuard: true }, "", "/");
    act(() => result.current.requestLeave(vi.fn()));
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(result.current.leavePromptOpen).toBe(false);

    unmount();
    expect(window.history.state).toEqual({ keep: 2 });
  });

  it("wraps a primitive history state in the sentinel object", () => {
    window.history.replaceState("plain", "", "/");
    const { unmount } = renderHook(() => useLeaveGuard(true, vi.fn()));
    expect(window.history.state).toEqual({ __fitplanLeaveGuard: true });
    unmount();
    expect(window.history.state).toEqual({});
  });
});
