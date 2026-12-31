import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ScanSourceSheet } from "../molecules";

import "../../utils/i18n";

const utilsMocks = vi.hoisted(() => ({
  decode: vi.fn(),
}));

const qrMocks = vi.hoisted(() => ({
  toDataURL: vi.fn(),
}));

vi.mock("../../utils/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../utils/index")>();
  return {
    ...actual,
    decodeFriendCodeFromImage: (...args: unknown[]) => utilsMocks.decode(...args),
  };
});

vi.mock("qrcode", () => ({
  default: {
    toDataURL: (...args: unknown[]) => qrMocks.toDataURL(...args),
  },
}));

const mediaQuery = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("ScanSourceSheet, ReorderControls and InviteCard", () => {
it("chooses camera or album and closes from the backdrop", () => {
    const onCamera = vi.fn();
    const onAlbum = vi.fn();
    const onClose = vi.fn();
    render(<ScanSourceSheet onCamera={onCamera} onAlbum={onAlbum} onClose={onClose} />);
    expect(document.querySelector(".scan-source-title")).toBeInTheDocument();
    const items = document.querySelectorAll<HTMLElement>(".scan-source-item");
    expect(items).toHaveLength(2);
    fireEvent.click(items[0]);
    expect(onCamera).toHaveBeenCalled();
    fireEvent.click(items[1]);
    expect(onAlbum).toHaveBeenCalled();
    fireEvent.click(document.querySelector(".sheet-overlay") as HTMLElement);
    expect(onClose).toHaveBeenCalled();
  });
  });
