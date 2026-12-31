import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QrScanner } from "../molecules";

import "../../utils/i18n";

const loadQrDecoder = vi.fn<(...args: unknown[]) => Promise<() => { data: string }>>(async () => () => ({ data: "fit:ABC123" }));

const decodeFriendCode = vi.fn<(...args: unknown[]) => { detected: boolean; code: string }>(() => ({ detected: true, code: "ABC123" }));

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

const setMediaDevices = (value: unknown) => {
  Object.defineProperty(navigator, "mediaDevices", { value, configurable: true });
};

vi.mock("../../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api")>();
  return {
    ...actual,
    uploadExerciseGif: (...args: unknown[]) => mocks.uploadExerciseGif(...args),
  };
});

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn(async () => "data:image/png;base64,qr") },
}));

const __activePiece = vi.hoisted(() => ({ value: 0 }));

vi.mock("../../utils/index", async (importOriginal) => {
  const actual = await importOriginal<Record<PropertyKey, unknown>>();
  const variants: Array<((io: typeof importOriginal) => Promise<Record<PropertyKey, unknown>>) | null> = [async (io) => { const fn = async (importOriginal: typeof io) => {
  const actual = await importOriginal<typeof import("../../utils/index")>();
  return {
    ...actual,
    loadQrDecoder: (...args: unknown[]) => loadQrDecoder(...args),
    decodeFriendCode: (...args: unknown[]) => decodeFriendCode(...args),
  };
}; return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; },
    async (io) => { const fn = async (importOriginal: typeof io) => {
  const actual = await importOriginal<typeof import("../../utils/index")>();
  return {
    ...actual,
    loadQrDecoder: (...args: unknown[]) => mocks.loadQrDecoder(...args),
    decodeFriendCode: (...args: unknown[]) => mocks.decodeFriendCode(...args),
  };
}; return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; }];
  const providers = await Promise.all([
    (variants[0] ? await variants[0](importOriginal) : null),
    (variants[1] ? await variants[1](importOriginal) : null)
  ]);
  const getProvider = () => providers[__activePiece.value] ?? providers[0] ?? actual;
  return new Proxy({} as Record<PropertyKey, unknown>, {
    get: (_t, prop) => {
      const p = getProvider();
      if (p != null && prop in p) return p[prop];
      return actual == null ? undefined : actual[prop];
    },
    has: (_t, prop) => {
      const p = getProvider();
      return (p != null && prop in p) || (actual != null && prop in actual);
    },
    ownKeys: () => {
      const keys = new Set([
        ...providers.flatMap((p) => (p && typeof p === "object" ? Reflect.ownKeys(p) : [])),
        ...(actual && typeof actual === "object" ? Reflect.ownKeys(actual) : []),
      ]);
      return [...keys];
    },
    getOwnPropertyDescriptor: (_t, prop) => {
      const p = getProvider();
      const value = p != null && prop in p ? p[prop] : actual == null ? undefined : actual[prop];
      return { configurable: true, enumerable: true, writable: true, value };
    },
  });
});

describe("QrScanner part 1", () => {
  beforeEach(() => { __activePiece.value = 0; });
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("QrScanner", () => {
it("shows unavailable and denied errors, retries and closes", async () => {
    const onClose = vi.fn();
    const original = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
    Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true });
    const { unmount } = render(<QrScanner onClose={onClose} />);
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    fireEvent.click(screen.getAllByRole("button")[0] as HTMLElement);
    unmount();
    const getUserMedia = vi.fn().mockRejectedValue(Object.assign(new Error("denied"), { name: "NotAllowedError" }));
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
    render(<QrScanner onClose={onClose} />);
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    const buttons = screen.getAllByRole("button");
    fireEvent.click(buttons[buttons.length - 1]);
    expect(onClose).toHaveBeenCalled();
    getUserMedia.mockRejectedValueOnce(new Error("no camera"));
    fireEvent.click(buttons[0]);
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    Object.defineProperty(navigator, "mediaDevices", original ?? { value: undefined, configurable: true });
  });

it("decodes a frame and releases the camera tracks", async () => {
    const stop = vi.fn();
    const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const frames: Array<() => void> = [];
    vi.stubGlobal("requestAnimationFrame", vi.fn((callback: () => void) => {
      frames.push(callback);
      return frames.length;
    }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 })),
    } as never);
    const onDetect = vi.fn();
    render(<QrScanner onDetect={onDetect} />);
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    const video = document.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(video, "readyState", { value: 4, configurable: true });
    Object.defineProperty(video, "videoWidth", { value: 100, configurable: true });
    Object.defineProperty(video, "videoHeight", { value: 100, configurable: true });
    await waitFor(() => expect(frames.length).toBeGreaterThan(0));
    expect(frames[0]).toBeTypeOf("function");
    act(() => {
      (frames[0] as () => void)();
    });
    await waitFor(() => expect(onDetect).toHaveBeenCalledWith("ABC123"));
    expect(stop).toHaveBeenCalled();
    expect(decodeFriendCode).toHaveBeenCalled();
    expect(loadQrDecoder).toHaveBeenCalled();
  });
  });
});

describe("QrScanner part 2", () => {
  beforeEach(() => { __activePiece.value = 1; });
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

  describe("batch 4: QrScanner", () => {
const frames = () => {
    const list: Array<() => void> = [];
    vi.stubGlobal("requestAnimationFrame", vi.fn((callback: FrameRequestCallback) => {
      list.push(() => callback(0));
      return list.length;
    }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    return list;
  };

it("stops tracks when unmounted while the camera request is pending", async () => {
    let resolveStream!: (stream: MediaStream) => void;
    const stop = vi.fn();
    const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;
    const getUserMedia = vi.fn(() => new Promise<MediaStream>((resolve) => { resolveStream = resolve; }));
    setMediaDevices({ getUserMedia });
    const view = render(<QrScanner />);
    await act(async () => { await Promise.resolve(); });
    view.unmount();
    await act(async () => {
      resolveStream(stream);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(stop).toHaveBeenCalled();
  });

it("ignores a camera rejection after unmount", async () => {
    let rejectStream!: (reason?: unknown) => void;
    const getUserMedia = vi.fn(() => new Promise<MediaStream>((_, reject) => { rejectStream = reject; }));
    setMediaDevices({ getUserMedia });
    const view = render(<QrScanner />);
    await act(async () => { await Promise.resolve(); });
    view.unmount();
    await act(async () => {
      rejectStream(new Error("no camera"));
      await Promise.resolve();
    });
  });

it("stops tracks when unmounted while the decoder loads", async () => {
    const stop = vi.fn();
    const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;
    setMediaDevices({ getUserMedia: vi.fn(async () => stream) });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    let resolveDecoder!: (decoder: unknown) => void;
    mocks.loadQrDecoder.mockImplementationOnce(() => new Promise((resolve) => { resolveDecoder = resolve; }));
    const view = render(<QrScanner />);
    await waitFor(() => expect(mocks.loadQrDecoder).toHaveBeenCalled());
    view.unmount();
    await act(async () => {
      resolveDecoder(() => null);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(stop).toHaveBeenCalled();
  });

it("skips decoding before a decoder exists and stops ticking after unmount", async () => {
    const stop = vi.fn();
    const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;
    setMediaDevices({ getUserMedia: vi.fn(async () => stream) });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    mocks.loadQrDecoder.mockResolvedValueOnce(null);
    const list = frames();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 })),
    } as never);
    const view = render(<QrScanner onDetect={vi.fn()} />);
    await waitFor(() => expect(list.length).toBeGreaterThan(0));
    const video = view.container.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(video, "readyState", { value: 4, configurable: true });
    Object.defineProperty(video, "videoWidth", { value: 100, configurable: true });
    Object.defineProperty(video, "videoHeight", { value: 100, configurable: true });
    mocks.decodeFriendCode.mockClear();
    act(() => { list[0](); });
    expect(mocks.decodeFriendCode).not.toHaveBeenCalled();
    expect(list.length).toBeGreaterThan(1);
    view.unmount();
    act(() => { list[0](); });
  });

it("keeps polling when a frame decodes to no friend code", async () => {
    const stop = vi.fn();
    const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;
    setMediaDevices({ getUserMedia: vi.fn(async () => stream) });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    mocks.decodeFriendCode.mockReturnValueOnce({ detected: true, code: null });
    const list = frames();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 })),
    } as never);
    const view = render(<QrScanner onDetect={vi.fn()} />);
    await waitFor(() => expect(list.length).toBeGreaterThan(0));
    const video = view.container.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(video, "readyState", { value: 4, configurable: true });
    Object.defineProperty(video, "videoWidth", { value: 100, configurable: true });
    Object.defineProperty(video, "videoHeight", { value: 100, configurable: true });
    act(() => { list[0](); });
    expect(mocks.decodeFriendCode).toHaveBeenCalled();
    expect(list.length).toBeGreaterThan(1);
    view.unmount();
  });

it("skips frames without a ready video and without a 2D context", async () => {
    const stream = { getTracks: () => [{ stop: vi.fn() }] } as unknown as MediaStream;
    setMediaDevices({ getUserMedia: vi.fn(async () => stream) });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    mocks.loadQrDecoder.mockResolvedValueOnce(null);
    const list = frames();
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null as never);
    const view = render(<QrScanner onDetect={vi.fn()} />);
    await waitFor(() => expect(list.length).toBeGreaterThan(0));
    act(() => { list[0](); });
    expect(getContext).not.toHaveBeenCalled();
    const video = view.container.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(video, "readyState", { value: 4, configurable: true });
    Object.defineProperty(video, "videoWidth", { value: 100, configurable: true });
    Object.defineProperty(video, "videoHeight", { value: 100, configurable: true });
    act(() => { list[1](); });
    expect(getContext).toHaveBeenCalled();
    view.unmount();
  });
  });
});
