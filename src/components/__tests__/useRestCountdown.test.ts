import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useRestCountdown } from "../molecules/RestTimer/useRestCountdown";

import "../../utils/i18n";

const mocks = vi.hoisted(() => ({
  loadQrDecoder: vi.fn(),
  decodeFriendCode: vi.fn(),
  uploadExerciseGif: vi.fn(),
}));

const matchMedia = () => ({
  matches: true,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");

const reducedMatchMedia = () => ({
  matches: true,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

vi.mock("../../utils/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../utils/index")>();
  return {
    ...actual,
    loadQrDecoder: (...args: unknown[]) => mocks.loadQrDecoder(...args),
    decodeFriendCode: (...args: unknown[]) => mocks.decodeFriendCode(...args),
  };
});

vi.mock("../../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib")>();
  return {
    ...actual,
    uploadExerciseGif: (...args: unknown[]) => mocks.uploadExerciseGif(...args),
  };
});

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn(async () => "data:image/png;base64,qr") },
}));



describe("useRestCountdown part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(matchMedia));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  mocks.loadQrDecoder.mockReset().mockResolvedValue(() => ({ data: "fit:ABC123" }));
  mocks.decodeFriendCode.mockReset().mockReturnValue({ detected: true, code: "ABC123" });
  mocks.uploadExerciseGif.mockReset().mockResolvedValue({ url: "https://cdn.test/a.gif" });
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (originalMediaDevices) Object.defineProperty(navigator, "mediaDevices", originalMediaDevices);
  else Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true });
});

  describe("batch 4: useRestCountdown", () => {
it("starts from addTime without an api ref and clears active alert timeouts", () => {
    vi.useFakeTimers();
    const noApi = renderHook(() => useRestCountdown({ enabled: true, secs: 5, sound: "off", vibrate: false }));
    act(() => {
      noApi.result.current.stop();
      noApi.result.current.addTime();
    });
    expect(noApi.result.current.remaining).toBe(5);
    noApi.unmount();

    const apiRef: { current: { start?: (o?: { secs?: number | null; enabled?: boolean | null }) => boolean; stop?: () => void } | null } = { current: null };
    const { result, unmount } = renderHook(() => useRestCountdown({
      enabled: true,
      secs: 5,
      apiRef,
      sound: "off",
      vibrate: false,
      flash: true,
    }));
    act(() => { apiRef.current?.start?.({ secs: 5 }); });
    act(() => { apiRef.current?.start?.({ secs: 3 }); });
    expect(result.current.remaining).toBe(5);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(result.current.flashing).toBe(true);
    act(() => { result.current.stop(); });
    unmount();
  });
  });
});

describe("useRestCountdown part 2", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("useRestCountdown optional branches", () => {
it("finishes without a flash and leaves a replaced ref untouched on unmount", () => {
    vi.useFakeTimers();
    const apiRef: { current: { start?: () => boolean; stop?: () => void } | null } = { current: null };
    const onFinish = vi.fn();
    const { result, unmount } = renderHook(() => useRestCountdown({
      enabled: true,
      secs: 5,
      apiRef,
      sound: "off",
      vibrate: false,
      flash: false,
      onFinish,
    }));
    act(() => { result.current.startTimer({ secs: 5 }); });
    act(() => { vi.advanceTimersByTime(5000); });
    expect(result.current.justDone).toBe(true);
    expect(result.current.flashing).toBe(false);
    expect(onFinish).toHaveBeenCalledTimes(1);

    const replacement = { start: vi.fn(), stop: vi.fn() };
    apiRef.current = replacement;
    unmount();
    expect(apiRef.current).toBe(replacement);
  });
  });
});

describe("useRestCountdown part 3", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(reducedMatchMedia));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

  describe("RestTimer and useRestCountdown", () => {
it("counts down, adds time, alerts and resets", () => {
    vi.useFakeTimers();
    const apiRef: { current: { start?: (o?: { secs?: number | null; enabled?: boolean | null }) => boolean; stop?: () => void } | null } = { current: null };
    const onFinish = vi.fn();
    const onStart = vi.fn();
    const { result } = renderHook(() => useRestCountdown({
      enabled: true,
      secs: 10,
      apiRef,
      sound: "off",
      vibrate: true,
      flash: true,
      onFinish,
      onStart,
    }));
    expect(result.current.remaining).toBeNull();
    const start = apiRef.current?.start;
    expect(start).toBeTypeOf("function");
    act(() => {
      expect((start as (options?: { secs?: number | null; enabled?: boolean | null }) => boolean)({ secs: 3 })).toBe(true);
    });
    expect(onStart).toHaveBeenCalled();
    expect(result.current.remaining).toBe(5);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.remaining).toBe(4);
    act(() => result.current.addTime());
    expect(result.current.remaining).toBe(19);
    act(() => vi.advanceTimersByTime(19000));
    expect(result.current.remaining).toBe(0);
    expect(result.current.justDone).toBe(true);
    expect(result.current.flashing).toBe(true);
    expect(onFinish).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(1300));
    expect(result.current.flashing).toBe(false);
    act(() => vi.advanceTimersByTime(6000));
    expect(result.current.justDone).toBe(false);
    act(() => result.current.addTime());
    expect(result.current.remaining).toBe(15);
    act(() => result.current.reset());
    expect(result.current.remaining).toBeNull();
    expect(onFinish).toHaveBeenCalledTimes(2);
    act(() => result.current.stop());
  });

it("refuses to start when disabled and supports callback apiRef", () => {
    const apiRef = vi.fn();
    const { result } = renderHook(() => useRestCountdown({ enabled: false, secs: 0, apiRef }));
    expect(apiRef).toHaveBeenCalledWith(expect.objectContaining({ start: expect.any(Function) }));
    expect(result.current.startTimer()).toBe(false);
    act(() => {
      expect(result.current.startTimer({ enabled: true, secs: 1 })).toBe(true);
    });
    expect(result.current.remaining).toBe(5);
    act(() => result.current.stop());
    apiRef.mockClear();
    const second = renderHook(() => useRestCountdown({ enabled: true, secs: 5, apiRef }));
    second.unmount();
    expect(apiRef).toHaveBeenCalledWith(null);
  });
  });
});
