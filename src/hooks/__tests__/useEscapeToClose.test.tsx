import { act, fireEvent, render,renderHook } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { useEscapeToClose } from "../useEscapeToClose";

import "../../utils/i18n";

const Harness = ({ onClose, enabled = true }: { onClose?: () => void; enabled?: boolean }) => {
  useEscapeToClose(onClose, enabled);
  return <div>h</div>;
};





describe("useEscapeToClose part 1", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

  describe("simple hooks", () => {
it("closes only the topmost overlay on Escape", () => {
    const first = vi.fn();
    const second = vi.fn();
    const one = renderHook(() => useEscapeToClose(first));
    const two = renderHook(() => useEscapeToClose(second));
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    two.unmount();
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(first).toHaveBeenCalledTimes(1);
    one.unmount();
  });
  });
});

describe("useEscapeToClose part 2", () => {
  afterEach(() => {
  document.body.innerHTML = "";
});

  describe("useEscapeToClose hook", () => {
  it("closes only when enabled and topmost", () => {
    const onClose = vi.fn();
    const { rerender, unmount } = render(<Harness onClose={onClose} enabled={false} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    rerender(<Harness onClose={onClose} enabled={true} />);
    fireEvent.keyDown(window, { key: "Enter" });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("handles missing onClose safely", () => {
    render(<Harness />);
    expect(() => fireEvent.keyDown(window, { key: "Escape" })).not.toThrow();
  });
});

  describe("useEscapeToClose stack and key guards", () => {
  it("ignores non-Escape keys and only closes the topmost overlay", () => {
    const first = vi.fn();
    const second = vi.fn();
    const one = renderHook(() => useEscapeToClose(first));
    const two = renderHook(() => useEscapeToClose(second));

    act(() => { fireEvent.keyDown(window, { key: "Enter" }); });
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();

    act(() => { fireEvent.keyDown(window, { key: "Escape" }); });
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();

    two.unmount();
    act(() => { fireEvent.keyDown(window, { key: "Escape" }); });
    expect(first).toHaveBeenCalledTimes(1);
    one.unmount();

    const disabled = renderHook(() => useEscapeToClose(first, false));
    act(() => { fireEvent.keyDown(window, { key: "Escape" }); });
    expect(first).toHaveBeenCalledTimes(1);
    disabled.unmount();

    const noop = renderHook(() => useEscapeToClose());
    act(() => { fireEvent.keyDown(window, { key: "Escape" }); });
    noop.unmount();
  });
});
});

describe("useEscapeToClose part 3", () => {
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
it("useEscapeToClose handles Escape without a callback and ignores unrelated keys", () => {
    const noop = renderHook(() => useEscapeToClose());
    act(() => { fireEvent.keyDown(window, { key: "Enter" }); });
    expect(() => {
      act(() => { fireEvent.keyDown(window, { key: "Escape" }); });
    }).not.toThrow();
    noop.unmount();
  });
  });
});
