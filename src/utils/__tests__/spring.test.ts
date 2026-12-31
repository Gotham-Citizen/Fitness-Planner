import { afterEach, describe, expect, it, vi } from "vitest";

import { springTo } from "../spring";

vi.mock("jsqr", () => ({ default: vi.fn(() => ({ data: "fp-xyz" })) }));

const originalCreateObjectURL = URL.createObjectURL;

const originalRevokeObjectURL = URL.revokeObjectURL;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  Object.defineProperty(URL, "createObjectURL", {
    value: originalCreateObjectURL,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    value: originalRevokeObjectURL,
    configurable: true,
    writable: true,
  });
});

describe("spring fallback and stop branches", () => {
it("finishes immediately when animation frames are unavailable", () => {
    vi.stubGlobal("requestAnimationFrame", undefined);
    const onUpdate = vi.fn();
    const onRest = vi.fn();
    const stop = springTo({ from: 0, to: 10, onUpdate, onRest });
    expect(onUpdate).toHaveBeenCalledWith(10);
    expect(onRest).toHaveBeenCalledTimes(1);
    expect(() => stop()).not.toThrow();
  });

it("does nothing when a scheduled frame runs after stop", () => {
    const frame = { current: null as FrameRequestCallback | null };
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((cb: FrameRequestCallback) => {
        frame.current = cb;
        return 5;
      }),
    );
    const cancel = vi.fn();
    vi.stubGlobal("cancelAnimationFrame", cancel);
    const onUpdate = vi.fn();
    const stop = springTo({ from: 0, to: 10, onUpdate });
    stop();
    expect(cancel).toHaveBeenCalledWith(5);
    expect(frame.current).not.toBeNull();
    frame.current?.(performance.now());
    expect(onUpdate).not.toHaveBeenCalled();
  });

it("steps to rest and reports intermediate updates", () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const frame = { current: null as FrameRequestCallback | null };
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((cb: FrameRequestCallback) => {
        frame.current = cb;
        return 1;
      }),
    );
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const onUpdate = vi.fn();
    const onRest = vi.fn();
    springTo({ from: 0, to: 20, onUpdate, onRest });
    let frames = 0;
    while (frame.current && frames < 2000) {
      frames += 1;
      now += 16;
      const cb = frame.current;
      frame.current = null;
      cb(now);
    }
    expect(onRest).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenLastCalledWith(20);
  });
  });
