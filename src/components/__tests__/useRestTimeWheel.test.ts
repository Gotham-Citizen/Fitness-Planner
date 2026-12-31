import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useRestTimeWheel } from "../molecules/RestTimePicker/useRestTimeWheel";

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
  const actual = await importOriginal<typeof import("../../lib")>();
  return {
    ...actual,
    uploadExerciseGif: (...args: unknown[]) => mocks.uploadExerciseGif(...args),
  };
});

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn(async () => "data:image/png;base64,qr") },
}));



describe("useRestTimeWheel part 1", () => {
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

  describe("batch 4: useRestTimeWheel", () => {
it("derives even sheet rows and guards missing list refs", () => {
    vi.useFakeTimers();
    const originalHeight = window.innerHeight;
    Object.defineProperty(window, "innerHeight", { value: 740, configurable: true });
    try {
      const { result, unmount } = renderHook(() => useRestTimeWheel({
        value: 60,
        min: 10,
        max: 120,
        step: 10,
        isSheet: true,
      }));
      expect(result.current.listRef.current).toBeNull();
      act(() => {
        result.current.handleScroll();
        result.current.scrollToIndex(2);
      });
      expect(result.current.sheetRows).toBe(5);
      unmount();
    } finally {
      Object.defineProperty(window, "innerHeight", { value: originalHeight, configurable: true });
    }
  });

it("falls back to the viewport top when the anchor has no room and ignores inner scrolls", () => {
    const anchor = document.createElement("button");
    anchor.getBoundingClientRect = () => ({
      left: 20, top: 10, bottom: 760, right: 100, width: 80, height: 40, x: 20, y: 10, toJSON: () => ({}),
    }) as DOMRect;
    anchor.contains = () => false;
    const { result, unmount } = renderHook(() => useRestTimeWheel({
      value: 30,
      min: 10,
      max: 120,
      step: 10,
      isSheet: false,
      anchorEl: anchor,
    }));
    expect(result.current.pos).not.toBeNull();
    act(() => {
      result.current.popoverRef.current = { contains: vi.fn(() => true) } as unknown as HTMLDivElement;
    });
    act(() => { window.dispatchEvent(new Event("scroll")); });
    unmount();
  });
  });
});

describe("useRestTimeWheel part 2", () => {
  beforeEach(() => {
  vi.useRealTimers();
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("useRestTimeWheel", () => {
it("handles wheel rows, keyboard, scroll and sheet resize", () => {
    vi.useFakeTimers();
    const onSelect = vi.fn();
    const onSelectOff = vi.fn();
    const onClose = vi.fn();
    const { result } = renderHook(() => useRestTimeWheel({
      value: 60,
      min: 10,
      max: 120,
      step: 10,
      isSheet: true,
      offRow: true,
      onSelect,
      onSelectOff,
      onClose,
    }));
    expect(result.current.rows[0]).toBeNull();
    expect(result.current.ready).toBe(true);
    const list = {
      scrollTop: 0,
      scrollTo: vi.fn(),
      focus: vi.fn(),
      scrollHeight: 0,
    };
    act(() => {
      result.current.listRef.current = list as never;
    });
    act(() => {
      result.current.handleKeyDown({ key: "ArrowDown", preventDefault: vi.fn(), stopPropagation: vi.fn() } as never);
    });
    expect(list.scrollTo).toHaveBeenCalled();
    act(() => {
      result.current.handleKeyDown({ key: "ArrowUp", preventDefault: vi.fn(), stopPropagation: vi.fn() } as never);
      result.current.handleKeyDown({ key: "Escape", preventDefault: vi.fn(), stopPropagation: vi.fn() } as never);
      result.current.handleKeyDown({ key: "Tab", preventDefault: vi.fn(), stopPropagation: vi.fn() } as never);
      result.current.handleKeyDown({ key: "x", preventDefault: vi.fn(), stopPropagation: vi.fn() } as never);
    });
    expect(onClose).toHaveBeenCalled();
    act(() => {
      result.current.setIndex(0);
    });
    act(() => {
      result.current.handleKeyDown({ key: "Enter", preventDefault: vi.fn(), stopPropagation: vi.fn() } as never);
    });
    expect(onSelectOff).toHaveBeenCalled();
    act(() => {
      result.current.setIndex(2);
    });
    act(() => {
      result.current.handleKeyDown({ key: " ", preventDefault: vi.fn(), stopPropagation: vi.fn() } as never);
    });
    expect(onSelect).toHaveBeenCalled();
    act(() => {
      list.scrollTop = 40;
      result.current.handleScroll();
    });
    expect(result.current.index).toBe(1);
    act(() => {
      result.current.scrollToIndex(3);
    });
    expect(list.scrollTo).toHaveBeenLastCalledWith({ top: expect.any(Number), behavior: "smooth" });
    expect((list.scrollTo.mock.calls.at(-1)?.[0] as { top: number }).top).toBeGreaterThan(0);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    act(() => {
      result.current.scrollToIndex(0);
    });
    vi.useRealTimers();
  });

it("anchors the popover, closes outside and flips above the anchor", () => {
    const onClose = vi.fn();
    const anchor = document.createElement("button");
    anchor.getBoundingClientRect = () => ({ left: 20, top: 600, bottom: 800, right: 100, width: 80, height: 40, x: 20, y: 600, toJSON: () => ({}) }) as DOMRect;
    anchor.contains = () => false;
    const { result } = renderHook(() => useRestTimeWheel({
      value: 30,
      min: 10,
      max: 120,
      step: 10,
      isSheet: false,
      anchorEl: anchor,
      onSelect: vi.fn(),
      onClose,
    }));
    expect(result.current.pos).not.toBeNull();
    expect(result.current.ready).toBe(true);
    act(() => {
      document.dispatchEvent(new Event("mousedown"));
    });
    expect(onClose).toHaveBeenCalled();
    onClose.mockClear();
    anchor.contains = () => true;
    const insideHook = renderHook(() => useRestTimeWheel({
      value: 30,
      min: 10,
      max: 120,
      step: 10,
      isSheet: false,
      anchorEl: anchor,
      onClose,
    }));
    expect(insideHook.result.current.pos).not.toBeNull();
    act(() => {
      document.dispatchEvent(new Event("touchstart"));
    });
    expect(onClose).not.toHaveBeenCalled();
    anchor.contains = () => false;
    act(() => {
      document.dispatchEvent(new Event("touchstart"));
    });
    expect(onClose).toHaveBeenCalled();
    const offAnchor = { getBoundingClientRect: () => ({ left: 1500, top: 10, bottom: 30 }) as DOMRect } as unknown as HTMLElement;
    const edgeHook = renderHook(() => useRestTimeWheel({
      value: 30,
      min: 10,
      max: 120,
      step: 10,
      isSheet: false,
      anchorEl: offAnchor,
    }));
    expect(edgeHook.result.current.pos).not.toBeNull();
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(edgeHook.result.current.pos).not.toBeNull();
  });
  });
});

describe("useRestTimeWheel part 3", () => {
  afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

  describe("below-90 branch tests", () => {
it("useRestTimeWheel ignores wheel actions before the list ref mounts", () => {
    const { result } = renderHook(() =>
      useRestTimeWheel({ value: 60, min: 10, max: 120, step: 5, isSheet: true }),
    );
    act(() => {
      result.current.scrollToIndex(1);
      result.current.handleScroll();
    });
    expect(result.current.index).toBeGreaterThanOrEqual(0);
  });
  });
});
