import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ROW_EXIT_MS, UNDO_MS } from "../organisms/EditWorkoutView/editWorkoutModel";
import { usePendingDelete } from "../organisms/EditWorkoutView/usePendingDelete";

import "../../utils/i18n";

vi.mock("../molecules/QrScanner/QrScanner", () => ({
  QrScanner: ({ onDetect, onClose }: { onDetect: (code: string) => void; onClose: () => void }) => (
    <div data-testid="qr-scanner">
      <button type="button" onClick={() => onDetect("CODE123")}>detect</button>
      <button type="button" onClick={onClose}>close-scan</button>
    </div>
  ),
}));

vi.mock("../molecules/QrImagePicker/QrImagePicker", () => ({
  QrImagePicker: ({ onDetect, onCancel }: { onDetect: (code: string) => void; onCancel: () => void }) => (
    <div data-testid="qr-image">
      <button type="button" onClick={() => onDetect("IMGCODE")}>detect-image</button>
      <button type="button" onClick={onCancel}>cancel-image</button>
    </div>
  ),
}));

vi.mock("../molecules/ScanSourceSheet/ScanSourceSheet", () => ({
  ScanSourceSheet: ({ onCamera, onAlbum, onClose }: { onCamera: () => void; onAlbum: () => void; onClose: () => void }) => (
    <div data-testid="scan-sheet">
      <button type="button" onClick={onCamera}>camera</button>
      <button type="button" onClick={onAlbum}>album</button>
      <button type="button" onClick={onClose}>close-sheet</button>
    </div>
  ),
}));

describe("usePendingDelete (part 1)", () => {
const media = (matches: boolean) => ({
  matches,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => media(false)));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("usePendingDelete", () => {
it("uses reduced-motion delays, commits timers, undo and unmount cleanup", () => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", vi.fn(() => media(true)));
    const remove = vi.fn();
    const { result, unmount } = renderHook(() => usePendingDelete(remove));
    act(() => result.current.requestRemove("l1", "e1"));
    expect(result.current.pendingDelete).toBe("e1");
    expect(result.current.leavingId).toBeNull();
    act(() => result.current.undoRemove());
    expect(result.current.pendingDelete).toBeNull();
    act(() => result.current.undoRemove());
    act(() => result.current.requestRemove("l1", "e1"));
    act(() => result.current.requestRemove("l1", "e2"));
    expect(remove).toHaveBeenCalledWith("l1", "e1");
    expect(result.current.pendingDelete).toBe("e2");
    act(() => {
      vi.advanceTimersByTime(UNDO_MS);
    });
    expect(remove).toHaveBeenCalledWith("l1", "e2");
    expect(result.current.pendingDelete).toBeNull();
    act(() => result.current.requestRemove("l1", "e3"));
    unmount();
    expect(remove).toHaveBeenCalledWith("l1", "e3");
  });

it("commits a row that is still leaving when the page unmounts", () => {
    vi.useFakeTimers();
    const remove = vi.fn();
    const { result, unmount } = renderHook(() => usePendingDelete(remove));
    act(() => result.current.requestRemove("l1", "e1"));
    expect(result.current.leavingId).toBe("e1");
    unmount();
    expect(remove).toHaveBeenCalledWith("l1", "e1");
  });

it("waits for the row exit before opening the undo window", () => {
    vi.useFakeTimers();
    const remove = vi.fn();
    const { result } = renderHook(() => usePendingDelete(remove));
    act(() => result.current.requestRemove("l1", "e1"));
    expect(result.current.leavingId).toBe("e1");
    expect(result.current.pendingDelete).toBeNull();
    act(() => result.current.requestRemove("l1", "e2"));
    expect(remove).toHaveBeenCalledWith("l1", "e1");
    expect(result.current.leavingId).toBe("e2");
    act(() => {
      vi.advanceTimersByTime(ROW_EXIT_MS);
    });
    expect(result.current.leavingId).toBeNull();
    expect(result.current.pendingDelete).toBe("e2");
    act(() => {
      vi.advanceTimersByTime(UNDO_MS);
    });
    expect(remove).toHaveBeenCalledWith("l1", "e2");
  });
  });
});

describe("usePendingDelete (part 2)", () => {
const mediaQuery = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("usePendingDelete branch edges", () => {
  it("commits a leaving row when the page unmounts", () => {
    vi.useFakeTimers();
    const remove = vi.fn();
    const { result, unmount } = renderHook(() => usePendingDelete(remove));
    act(() => result.current.requestRemove("l1", "e1"));
    expect(result.current.leavingId).toBe("e1");
    unmount();
    expect(remove).toHaveBeenCalledWith("l1", "e1");
  });
});
});
