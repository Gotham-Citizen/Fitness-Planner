import { act, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GifFrame } from "../atoms";

import "../../utils/i18n";

const matchMediaMock = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

const imageStub = (decode: (instance: number) => Promise<void>) => {
  let instance = 0;
  vi.stubGlobal("Image", class {
    src = "";
    crossOrigin = "";
    naturalWidth = 40;
    naturalHeight = 20;
    decode = () => {
      instance += 1;
      return decode(instance);
    };
  });
};

describe("GifFrame part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
  vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => { cb(0); return 0; }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("GifFrame rare canvas and unmount branches", () => {
it("falls back to the canvas when a 2d context is unavailable", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    imageStub(() => Promise.resolve());
    const { container, unmount } = render(<GifFrame src="data:image/gif;base64,NO_CTX_D" alt="noctx" />);
    await waitFor(() => expect(container.querySelector("canvas.gif-frame")).not.toBeNull());
    expect(container.querySelector("img.gif-frame")).toBeNull();
    unmount();
  });

it("ignores late extraction results and errors after unmount", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,FRAME_D");
    const resolvers: Array<() => void> = [];
    const rejecters: Array<(err: Error) => void> = [];
    imageStub(() => new Promise<void>((resolve, reject) => { resolvers.push(resolve); rejecters.push(reject); }));

    const lateSuccess = render(<GifFrame src="data:image/gif;base64,LATE_OK_D" alt="late" />);
    lateSuccess.unmount();
    await act(async () => { resolvers[0](); await Promise.resolve(); });

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const lateError = render(<GifFrame src="data:image/gif;base64,LATE_ERR_D" alt="late" />);
    lateError.unmount();
    await act(async () => { rejecters[1](new Error("late fail")); await Promise.resolve(); });
    warn.mockRestore();
  });

it("skips drawing the fallback canvas after it unmounts before decoding", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,NEVER_D");
    let resolveCanvas: () => void = () => {};
    let call = 0;
    imageStub(() => {
      call += 1;
      if (call === 1) return Promise.reject(new Error("extract fail"));
      return new Promise<void>((resolve) => { resolveCanvas = resolve; });
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { container, unmount } = render(<GifFrame src="data:image/gif;base64,CANVAS_UNMOUNT_D" alt="canvas" />);
    await waitFor(() => expect(container.querySelector("canvas.gif-frame")).not.toBeNull());
    unmount();
    await act(async () => { resolveCanvas(); await Promise.resolve(); });
    warn.mockRestore();
  });
  });
});

describe("GifFrame part 2", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining simple gaps", () => {
it("handles an unparsable GifFrame URL without CORS", async () => {
    vi.stubGlobal("Image", class {
      src = "";
      crossOrigin = "";
      naturalWidth = 10;
      naturalHeight = 10;
      decode = () => Promise.resolve();
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,FRAME_X");
    const { container } = render(<GifFrame src="http://[" alt="bad" />);
    await act(async () => { await Promise.resolve(); });
    expect(container).toBeInTheDocument();
  });
  });
});

describe("GifFrame part 3", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

  describe("atoms", () => {
it("renders GifFrame fallbacks", async () => {
    const { container: empty } = render(<GifFrame />);
    expect(empty).toBeEmptyDOMElement();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const decode = vi.fn().mockRejectedValue(new Error("fail"));
    vi.stubGlobal("Image", class {
      src = "";
      crossOrigin = "";
      naturalWidth = 0;
      naturalHeight = 0;
      decode = decode;
    });
    const { container } = render(<GifFrame src="https://example.com/a.gif" alt="demo" />);
    await waitFor(() => expect(container.querySelector("img.gif-frame")?.getAttribute("src")).toBe("https://example.com/a.gif"));
    warn.mockRestore();
  });

it("renders an extracted GifFrame image and handles prop changes", async () => {
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,FRAME");
    const decode = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("Image", class {
      src = "";
      crossOrigin = "";
      naturalWidth = 40;
      naturalHeight = 20;
      decode = decode;
    });

    const { container, rerender } = render(<GifFrame src="data:image/gif;base64,SUCCESS" alt="demo" />);
    expect(container.firstChild).toBeNull();
    await waitFor(() => expect(container.querySelector("img.gif-frame")?.getAttribute("src")).toBe("data:image/png;base64,FRAME"));
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 40, 20);

    // A cached source renders immediately without decoding again.
    const calls = decode.mock.calls.length;
    const cached = render(<GifFrame src="data:image/gif;base64,SUCCESS" alt="cached" />);
    expect(cached.container.querySelector("img.gif-frame")?.getAttribute("src")).toBe("data:image/png;base64,FRAME");
    expect(decode.mock.calls.length).toBe(calls);

    rerender(<GifFrame src="https://cdn.example.com/b.gif" alt="remote" />);
    await waitFor(() => expect(container.querySelector("img.gif-frame")?.getAttribute("src")).toBe("data:image/png;base64,FRAME"));

    rerender(<GifFrame />);
    expect(container.firstChild).toBeNull();
  });

it("loads GifFrame images without decode and falls back to a canvas context", async () => {
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,OK");
    const images: Array<{ crossOrigin: string; src: string; onload: (() => void) | null; onerror: (() => void) | null }> = [];
    vi.stubGlobal("Image", class {
      naturalWidth = 0;
      naturalHeight = 0;
      crossOrigin = "";
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      private source = "";
      // The stub must be constructible, so a class is the only option here.
      // eslint-disable-next-line no-restricted-syntax
      constructor() { images.push(this); }
      // eslint-disable-next-line no-restricted-syntax
      set src(value: string) {
        this.source = value;
        setTimeout(() => this.onload?.(), 0);
      }
      // eslint-disable-next-line no-restricted-syntax
      get src() { return this.source; }
    });

    const { container } = render(<GifFrame src="https://other.example/c.gif" alt="remote" />);
    await waitFor(() => expect(container.querySelector("img.gif-frame")?.getAttribute("src")).toBe("data:image/png;base64,OK"));
    expect(images[0].crossOrigin).toBe("anonymous");
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 100, 100);
  });

it("draws the GifFrame canvas and falls back to an img on decode failure", async () => {
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
    let calls = 0;
    const decode = vi.fn().mockImplementation(() => {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error("frame fail")) : Promise.resolve(undefined);
    });
    vi.stubGlobal("Image", class {
      src = "";
      crossOrigin = "";
      naturalWidth = 0;
      naturalHeight = 0;
      decode = decode;
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const { container } = render(<GifFrame src="data:image/gif;base64,CANVAS_OK" alt="ok" />);
    await waitFor(() => expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0));
    expect(container.querySelector("canvas.gif-frame")).not.toBeNull();
    warn.mockRestore();

    const failDecode = vi.fn().mockRejectedValue(new Error("always fails"));
    vi.stubGlobal("Image", class {
      src = "";
      crossOrigin = "";
      naturalWidth = 0;
      naturalHeight = 0;
      decode = failDecode;
    });
    const fallback = render(<GifFrame src="data:image/gif;base64,CANVAS_FAIL" alt="bad" />);
    await waitFor(() => expect(fallback.container.querySelector("img.gif-frame")?.getAttribute("src")).toBe("data:image/gif;base64,CANVAS_FAIL"));
  });
  });
});
