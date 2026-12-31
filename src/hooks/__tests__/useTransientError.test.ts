import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useTransientError } from "../useTransientError";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("useTransientError cleanup", () => {
it("unmounts cleanly when no error timer was started", () => {
    const { result, unmount } = renderHook(() => useTransientError());
    expect(() => unmount()).not.toThrow();
    expect(result.current.error).toBeNull();
  });
  });

describe("simple hooks", () => {
it("shows and clears a transient error", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useTransientError());
    act(() => result.current.showError("Boom"));
    expect(result.current.error).toBe("Boom");
    act(() => result.current.clearError());
    expect(result.current.error).toBeNull();
    act(() => result.current.showError(123));
    expect(result.current.error).toBe("123");
    act(() => result.current.showError(null));
    expect(result.current.error).toBeNull();
    act(() => result.current.showError("Timeout"));
    act(() => vi.advanceTimersByTime(5000));
    expect(result.current.error).toBeNull();
  });
  });
