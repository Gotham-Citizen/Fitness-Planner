import { act } from "react";

import { act as act_16, act as act_20,fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DayPickerSheet } from "../molecules";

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

const reactProps = (el: Element): Record<string, (...args: never[]) => unknown> => {
  const key = Object.keys(el).find((name) => name.startsWith("__reactProps$"));
  return (el as unknown as Record<string, Record<string, (...args: never[]) => unknown>>)[key as string];
};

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
  const variants: Array<((io: typeof importOriginal) => Promise<Record<PropertyKey, unknown>>) | null> = [null,
    async (io) => { const fn = async (importOriginal: typeof io) => {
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
    (variants[1] ? await variants[1](importOriginal) : null),
    (variants[2] ? await variants[2](importOriginal) : null)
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

describe("DayPickerSheet part 1", () => {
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

  describe("DayPickerSheet detached list guards", () => {
it("returns safely from keyboard move and scroll handling after unmount", () => {
    const { unmount } = render(
      <DayPickerSheet days={[0, 1, 2]} value={1} label="Start" />,
    );
    const dialog = screen.getByRole("dialog");
    const list = screen.getByRole("listbox");
    const onKeyDown = reactProps(dialog).onKeyDown as unknown as (event: Record<string, unknown>) => void;
    const onScroll = reactProps(list).onScroll as unknown as () => void;

    unmount();
    act(() => {
      onKeyDown({ key: "ArrowDown", preventDefault: vi.fn(), stopPropagation: vi.fn() });
      onScroll();
    });
    expect(document.querySelector(".wheel-sheet")).toBeNull();
  });
  });
});

describe("DayPickerSheet part 2", () => {
  beforeEach(() => { __activePiece.value = 1; });
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("DayPickerSheet", () => {
it("scrolls, loops, handles keys, notes and closes", () => {
    const onChange = vi.fn();
    const onClose = vi.fn();
    render(
      <DayPickerSheet
        days={[1, 2, 3, 4, 5, 6, 0]}
        value={1}
        onChange={onChange}
        onClose={onClose}
        label="Start day"
        locale="en"
        noteForDay={(day) => (day === 1 ? "Push" : null)}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "Start day" });
    const list = screen.getByRole("listbox", { name: "Start day" }) as HTMLUListElement;
    list.scrollTo = vi.fn();
    expect(dialog).toBeInTheDocument();
    expect(document.querySelector(".wheel-sheet-item-note")).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: "ArrowDown" });
    fireEvent.keyDown(dialog, { key: "ArrowUp" });
    fireEvent.keyDown(dialog, { key: "x" });
    Object.defineProperty(list, "scrollHeight", { value: 4000, configurable: true });
    Object.defineProperty(list, "clientHeight", { value: 220, configurable: true });
    Object.defineProperty(list, "scrollTop", { value: 10, writable: true, configurable: true });
    fireEvent.scroll(list);
    Object.defineProperty(list, "scrollTop", { value: 3900, writable: true, configurable: true });
    fireEvent.scroll(list);
    Object.defineProperty(list, "scrollTop", { value: 308 + 3 * 44, writable: true, configurable: true });
    fireEvent.scroll(list);
    fireEvent.keyDown(dialog, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(4);
    expect(onClose).toHaveBeenCalled();
    onClose.mockClear();
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(onClose).toHaveBeenCalled();
    const options = screen.getAllByRole("option");
    fireEvent.click(options[options.length - 1] as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith(0);
    fireEvent.click(document.querySelector(".wheel-sheet-backdrop") as HTMLElement);
    fireEvent.click(dialog);
    fireEvent.keyDown(dialog, { key: " ", preventDefault: vi.fn() });
    act_16(() => {
      window.dispatchEvent(new Event("resize"));
    });
  });
  });
});

describe("DayPickerSheet part 3", () => {
  beforeEach(() => { __activePiece.value = 2; });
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

  describe("batch 4: DayPickerSheet", () => {
it("uses an even-height row count fallback and closes on Escape", () => {
    const originalHeight = window.innerHeight;
    Object.defineProperty(window, "innerHeight", { value: 740, configurable: true });
    try {
      const onClose = vi.fn();
      render(
        <DayPickerSheet
          days={[1, 2, 3, 4, 5, 6, 0]}
          value={1}
          onChange={vi.fn()}
          onClose={onClose}
          label="Start day"
        />,
      );
      const list = screen.getByRole("listbox", { name: "Start day" }) as HTMLUListElement;
      act_20(() => { window.dispatchEvent(new Event("resize")); });
      expect(list.style.getPropertyValue("--wheel-sheet-rows")).toBe("5");
      const dialog = screen.getByRole("dialog", { name: "Start day" });
      fireEvent.keyDown(dialog, { key: "Escape" });
      expect(onClose).toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, "innerHeight", { value: originalHeight, configurable: true });
    }
  });
  });
});
