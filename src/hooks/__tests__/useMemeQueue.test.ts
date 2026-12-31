import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useMemeQueue } from "../useMemeQueue";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("simple hooks", () => {
it("queues meme reactions in order", () => {
    const { result } = renderHook(() => useMemeQueue());
    expect(result.current.current).toBeNull();
    const a = { id: "a" };
    const b = { id: "b" };
    act(() => result.current.enqueue(a as never));
    act(() => result.current.enqueue(null));
    act(() => result.current.enqueue(b as never));
    expect(result.current.current).toBe(a);
    act(() => result.current.dismiss());
    expect(result.current.current).toBe(b);
    act(() => result.current.clear());
    expect(result.current.current).toBeNull();
  });
  });
