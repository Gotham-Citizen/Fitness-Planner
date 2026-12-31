import { act, useContext } from "react";
import { renderToString } from "react-dom/server";

import { act as act_16, act as act_19,fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BottomSheetCloseContext } from "../molecules/BottomSheet/BottomSheetCloseContext";
import { BottomSheet } from "../molecules"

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

const matchMediaMock_20 = (matches = true) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

describe("BottomSheet part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), configurable: true, writable: true });
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("BottomSheet detached frames and close paths", () => {
it("applies frames with missing refs and closes after unmount", () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    }));
    const onClose = vi.fn();
    let closeSheet: (() => void) | null = null;
    const CaptureClose = () => {
      closeSheet = useContext(BottomSheetCloseContext);
      return null;
    };

    const view = render(
      <BottomSheet label="Pick" onClose={onClose}>
        <CaptureClose />
      </BottomSheet>,
    );
    const openFrame = frames[frames.length - 1];
    view.unmount();

    act(() => { openFrame(performance.now() + 16); });
    act(() => { closeSheet?.(); });
    const closeFrame = frames[frames.length - 1];
    act(() => { closeFrame(performance.now() + 1000); });

    expect(onClose).toHaveBeenCalled();
  });

it("handles the reduced-motion close after unmount", () => {
    vi.stubGlobal("matchMedia", matchMediaMock(true));
    const onClose = vi.fn();
    let closeSheet: (() => void) | null = null;
    const CaptureClose = () => {
      closeSheet = useContext(BottomSheetCloseContext);
      return null;
    };

    const view = render(
      <BottomSheet label="Pick" onClose={onClose}>
        <CaptureClose />
      </BottomSheet>,
    );
    view.unmount();
    act(() => { closeSheet?.(); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  });
});

describe("BottomSheet part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("BottomSheet", () => {
it("renders portalled content and closes from overlay", () => {
    const onClose = vi.fn();
    render(
      <BottomSheet label="Sheet" onClose={onClose}>
        <p>Sheet body</p>
      </BottomSheet>,
    );
    expect(screen.getByRole("dialog", { name: "Sheet" })).toBeInTheDocument();
    expect(screen.getByText("Sheet body")).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.click(document.querySelector(".sheet-overlay") as HTMLElement);
    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

it("ignores clicks inside the sheet and closes on Escape", () => {
    const onClose = vi.fn();
    render(
      <BottomSheet label="Sheet" onClose={onClose}>
        <p>Body</p>
      </BottomSheet>,
    );
    fireEvent.click(screen.getByRole("dialog"));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

it("animates open and close when motion is allowed", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const rafMap = new Map<number, FrameRequestCallback>();
    let seq = 0;
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      seq += 1;
      rafMap.set(seq, cb);
      return seq;
    }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn((id: number) => {
      rafMap.delete(id);
    }));
    const flush = (advance = 32) => {
      now += advance;
      const frames = [...rafMap.values()];
      rafMap.clear();
      act_16(() => frames.forEach((cb) => cb(now)));
    };
    const onClose = vi.fn();
    render(<BottomSheet label="Animated" onClose={onClose}><p>Body</p></BottomSheet>);
    const sheet = screen.getByRole("dialog");
    const overlayBg = document.querySelector(".sheet-overlay-bg") as HTMLElement;
    expect(sheet.style.transform).toBe("translateY(100%)");

    // A partial frame moves the sheet, later frames settle it open.
    flush(16);
    expect(sheet.style.transform).not.toBe("translateY(100%)");
    for (let i = 0; i < 300 && rafMap.size > 0; i += 1) flush(32);
    expect(sheet.style.transform).toBe("translateY(0%)");
    expect(overlayBg.style.opacity).toBe("0.45");

    // Missing transform and opacity values use the close defaults; a second
    // click while closing is ignored.
    sheet.style.transform = "none";
    overlayBg.style.opacity = "0";
    const overlay = document.querySelector(".sheet-overlay") as HTMLElement;
    fireEvent.click(overlay);
    fireEvent.click(overlay);
    expect(onClose).not.toHaveBeenCalled();
    for (let i = 0; i < 10 && rafMap.size > 0; i += 1) flush(40);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

it("parses transform and opacity fallbacks when closing", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const rafMap = new Map<number, FrameRequestCallback>();
    let seq = 0;
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      seq += 1;
      rafMap.set(seq, cb);
      return seq;
    }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn((id: number) => {
      rafMap.delete(id);
    }));
    const flush = (advance = 80) => {
      now += advance;
      const frames = [...rafMap.values()];
      rafMap.clear();
      act_16(() => frames.forEach((cb) => cb(now)));
    };
    const closeWith = (transform: string, opacity: string) => {
      const onClose = vi.fn();
      render(<BottomSheet label="Fallback" onClose={onClose}><p>Body</p></BottomSheet>);
      const sheet = screen.getByRole("dialog");
      const overlayBg = document.querySelector(".sheet-overlay-bg") as HTMLElement;
      sheet.style.transform = transform;
      overlayBg.style.opacity = opacity;
      fireEvent.click(document.querySelector(".sheet-overlay") as HTMLElement);
      for (let i = 0; i < 10 && onClose.mock.calls.length === 0; i += 1) flush();
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("dialog")).toBeNull();
    };

    // A percentage transform is parsed and empty opacity uses the default.
    closeWith("translateY(50%)", "");
    // A missing transform starts at zero; a numeric opacity is used.
    closeWith("", "0.2");
  });

it("stops the open animation on unmount", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    const cancel = vi.fn();
    let seq = 0;
    vi.stubGlobal("requestAnimationFrame", vi.fn(() => {
      seq += 1;
      return seq;
    }));
    vi.stubGlobal("cancelAnimationFrame", cancel);
    const { unmount } = render(<BottomSheet label="Unmount"><p>Body</p></BottomSheet>);
    unmount();
    expect(cancel).toHaveBeenCalled();
  });
  });
});

describe("BottomSheet part 3", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock_20());
  vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => { cb(performance.now()); return 1; }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

  describe("BottomSheet", () => {
  it("renders and closes on backdrop click", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(<BottomSheet label="Pick" onClose={onClose}>Hello</BottomSheet>);
    expect(screen.getByRole("dialog", { name: "Pick" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("dialog").parentElement as HTMLElement);
    act_19(() => { vi.advanceTimersByTime(200); });
    expect(onClose).toHaveBeenCalled();
  });

  it("closes on Escape and ignores inner click", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(<BottomSheet label="Pick" onClose={onClose}>Hello</BottomSheet>);
    fireEvent.click(screen.getByRole("dialog"));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Escape" });
    act_19(() => { vi.advanceTimersByTime(200); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("uses reduced-motion close path", () => {
    vi.stubGlobal("matchMedia", matchMediaMock_20(true));
    const onClose = vi.fn();
    render(<BottomSheet label="Pick" onClose={onClose}>Hello</BottomSheet>);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});
});

describe("BottomSheet part 4", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    media: "",
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("Batch 6 feasible branches", () => {
it("BottomSheet returns null during server rendering without document", () => {
    const originalDocument = globalThis.document;
    vi.stubGlobal("document", undefined);
    try {
      const html = renderToString(<BottomSheet label="Sheet"><span>child</span></BottomSheet>);
      expect(html).toBe("");
    } finally {
      vi.stubGlobal("document", originalDocument);
    }
  });
  });
});
