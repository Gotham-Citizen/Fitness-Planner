import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useLeaveGuard } from "../useLeaveGuard";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
  window.history.replaceState(null, "", "/");
});

describe("useLeaveGuard cleanup", () => {
it("leaves unrelated history state untouched when the marker is gone", () => {
    window.history.replaceState({ keep: 1 }, "", "/");
    const { unmount } = renderHook(() => useLeaveGuard(true, vi.fn()));
    expect(window.history.state.__fitplanLeaveGuard).toBe(true);
    window.history.replaceState({ keep: 2 }, "", "/");
    unmount();
    expect(window.history.state).toEqual({ keep: 2 });
  });
  });
