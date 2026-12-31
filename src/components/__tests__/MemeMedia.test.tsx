import { act, fireEvent,render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { MemeMedia } from "../atoms";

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

vi.mock("../../utils/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../utils/index")>();
  return {
    ...actual,
    loadQrDecoder: (...args: unknown[]) => mocks.loadQrDecoder(...args),
    decodeFriendCode: (...args: unknown[]) => mocks.decodeFriendCode(...args),
  };
});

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

describe("MemeMedia part 1", () => {
  afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

  describe("below-90 branch tests", () => {
it("MemeMedia stays silent inside an inert page layer", () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const { container } = render(
      <div inert>
        <MemeMedia src="/memes/a.mp4" sound />
      </div>,
    );
    expect(container.querySelector("video")).toBeInTheDocument();
    expect(play).not.toHaveBeenCalled();
  });

it("MemeMedia ignores a playback refusal that arrives after unmount", async () => {
    let rejectPlayback: ((error: Error) => void) | undefined;
    const play = vi.fn(
      () => new Promise<void>((_resolve, reject) => { rejectPlayback = reject; }),
    );
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const { unmount } = render(<MemeMedia src="/memes/b.mp4" sound />);
    unmount();
    await act(async () => {
      rejectPlayback?.(new Error("blocked"));
      await Promise.resolve();
    });
    expect(play).toHaveBeenCalled();
  });
  });
});

describe("MemeMedia part 2", () => {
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

  describe("batch 4: small components", () => {
it("MemeMedia stays silent inside an inert layer and ignores a late play rejection", async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const inertView = render(
      <div {...({ inert: true } as unknown as Record<string, unknown>)}>
        <MemeMedia src="/memes/a.mp4" sound />
      </div>,
    );
    expect(play).not.toHaveBeenCalled();
    inertView.unmount();

    let rejectPlay!: (reason?: unknown) => void;
    play.mockImplementationOnce(() => new Promise<void>((_, reject) => { rejectPlay = reject; }));
    const view = render(<MemeMedia src="/memes/b.mp4" sound />);
    await waitFor(() => expect(rejectPlay).toBeTypeOf("function"));
    view.unmount();
    await act(async () => {
      rejectPlay(new Error("blocked"));
      await Promise.resolve();
    });
  });
  });
});

describe("MemeMedia part 3", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining simple gaps", () => {
it("drops a MemeMedia video when it fails to load", () => {
    const first = render(<MemeMedia src="/memes/a.mp4" alt="clip" />);
    fireEvent.error(first.container.querySelector("video") as HTMLVideoElement);
    expect(first.container.querySelector("video")).toBeNull();
    first.unmount();

    const second = render(<MemeMedia src="/memes/a.mp4" sound alt="clip" />);
    fireEvent.error(second.container.querySelector("video") as HTMLVideoElement);
    expect(second.container.querySelector("video")).toBeNull();
  });
  });
});

describe("MemeMedia part 4", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

  describe("atoms", () => {
it("renders MemeMedia images and videos with sound fallback", async () => {
    const { container: empty } = render(<MemeMedia />);
    expect(empty).toBeEmptyDOMElement();
    const { container } = render(<MemeMedia src="/memes/a.gif" alt="cat" className="extra" />);
    expect(container.querySelector("img.meme-media.extra")).toBeInTheDocument();
    fireEvent.error(container.querySelector("img") as HTMLImageElement);
    expect(container.querySelector("img")).toBeNull();

    const play = vi.fn().mockRejectedValue(new Error("blocked"));
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const { container: video } = render(<MemeMedia src="/memes/a.mp4" sound alt="dog" />);
    expect(video.querySelector("video")).toBeInTheDocument();
    await waitFor(() => expect(video.querySelector(".meme-sound-toggle")).toBeInTheDocument());
    fireEvent.click(video.querySelector(".meme-sound-toggle") as HTMLElement);
    expect(play).toHaveBeenCalled();

    const { container: silent } = render(<MemeMedia src="/memes/b.mp4" />);
    expect(silent.querySelector("video")).toBeInTheDocument();
  });
  });
});
