import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CrossFade } from "../atoms";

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

const matchMediaMock_15 = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

describe("CrossFade part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("CrossFade repeated key swap", () => {
it("clears a still-running timer when another key change replaces it", () => {
    vi.useFakeTimers();
    const { rerender } = render(<CrossFade activeKey="a"><span>A</span></CrossFade>);
    rerender(<CrossFade activeKey="b"><span>B</span></CrossFade>);
    rerender(<CrossFade activeKey="c"><span>C</span></CrossFade>);
    act(() => { vi.advanceTimersByTime(300); });
    expect(document.querySelectorAll(".crossfade-layer")).toHaveLength(1);
  });
  });
});

describe("CrossFade part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock_15());
  vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => { cb(0); return 0; }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("CrossFade exiting layer updates", () => {
it("updates the live layer while the old layer is still leaving", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<CrossFade activeKey="a"><span>A</span></CrossFade>);
    rerender(<CrossFade activeKey="b"><span>B</span></CrossFade>);
    rerender(<CrossFade activeKey="b"><span>B2</span></CrossFade>);
    expect(screen.getByText("B2")).toBeInTheDocument();
    expect(container.querySelectorAll(".crossfade-layer.is-out")).toHaveLength(1);
  });
  });
});

describe("CrossFade part 3", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

  describe("atoms", () => {
it("crossfades between keys and updates the same key in place", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<CrossFade activeKey="a">A</CrossFade>);
    expect(screen.getByText("A")).toBeInTheDocument();
    rerender(<CrossFade activeKey="a">A2</CrossFade>);
    expect(screen.getByText("A2")).toBeInTheDocument();
    rerender(<CrossFade activeKey="b">B</CrossFade>);
    expect(container.querySelectorAll(".crossfade-layer")).toHaveLength(2);
    act(() => vi.advanceTimersByTime(300));
    expect(container.querySelectorAll(".crossfade-layer")).toHaveLength(1);
    expect(screen.getByText("B")).toBeInTheDocument();
  });
  });
});
