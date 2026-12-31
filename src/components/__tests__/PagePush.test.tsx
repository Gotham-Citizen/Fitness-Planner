import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PagePush } from "../atoms/PagePush/PagePush";

type PushProps = {
  pageKey: string;
  depth: number;
  directionHint?: "forward" | "back" | null;
  canGoBack?: boolean;
  onBack?: (() => void) | null;
  morph?: boolean;
  className?: string;
  children: React.ReactNode;
};

const renderPage = (props: Partial<PushProps> = {}) => {
  const base: PushProps = { pageKey: "a", depth: 0, children: <p>A</p> };
  const utils = render(<PagePush {...base} {...props} />);
  const rerenderWith = (next: Partial<PushProps>) => {
    utils.rerender(<PagePush {...base} {...props} {...next} />);
  };
  const root = () => utils.container.querySelector(".page-push") as HTMLDivElement;
  const enter = () => utils.container.querySelector(".page-push-enter") as HTMLDivElement | null;
  const exits = () => Array.from(utils.container.querySelectorAll(".page-push-exit"));
  // Let the initial "settled by swipe" guard window pass so navigations animate.
  act(() => { vi.advanceTimersByTime(1000); });
  return { ...utils, rerenderWith, root, enter, exits };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("PagePush", () => {
  it("renders one layer and keeps the default class", () => {
    const { root, enter, exits } = renderPage();
    expect(root().className).toBe("page-push");
    expect(enter()).toHaveTextContent("A");
    expect(exits()).toHaveLength(0);
    expect(enter()).not.toHaveAttribute("aria-hidden");
    expect(enter()).not.toHaveAttribute("inert");
  });

  it("adds a custom className while keeping the base classes", () => {
    const { root } = renderPage({ className: "extra" });
    expect(root().classList.contains("page-push")).toBe(true);
    expect(root().classList.contains("extra")).toBe(true);
  });

  it("switches depth 0 siblings instantly", () => {
    const { root, rerenderWith, enter, exits } = renderPage({ pageKey: "tabs-1" });
    rerenderWith({ pageKey: "tabs-2", children: <p>B</p> });
    expect(root().className).toBe("page-push");
    expect(enter()).toHaveTextContent("B");
    expect(exits()).toHaveLength(0);
  });

  it("pushes forward to a deeper page and drops the exit layer after the animation", () => {
    const { root, rerenderWith, enter, exits } = renderPage({ pageKey: "home", depth: 0 });
    rerenderWith({ pageKey: "detail", depth: 1, children: <p>Detail</p> });
    expect(root().classList.contains("is-forward")).toBe(true);
    expect(enter()).toHaveTextContent("Detail");
    expect(exits()).toHaveLength(1);
    expect(exits()[0]).toHaveTextContent("A");
    expect(exits()[0]).toHaveAttribute("aria-hidden", "true");
    expect(exits()[0]).toHaveAttribute("inert");

    act(() => { vi.advanceTimersByTime(350); });
    expect(root().className).toBe("page-push");
    expect(exits()).toHaveLength(0);
  });

  it("pops back to a shallower page", () => {
    const { root, rerenderWith, enter, exits } = renderPage({ pageKey: "detail", depth: 1 });
    rerenderWith({ pageKey: "home", depth: 0, children: <p>Home</p> });
    expect(root().classList.contains("is-back")).toBe(true);
    expect(enter()).toHaveTextContent("Home");
    expect(exits()).toHaveLength(1);
    expect(exits()[0]).toHaveTextContent("A");
  });

  it("uses the direction hint to animate sibling pages and tab switches", () => {
    const first = renderPage({ pageKey: "a", depth: 1 });
    first.rerenderWith({ pageKey: "b", depth: 1, directionHint: "back", children: <p>B</p> });
    expect(first.root().classList.contains("is-back")).toBe(true);

    const second = renderPage({ pageKey: "tab-a", depth: 0 });
    second.rerenderWith({ pageKey: "tab-b", depth: 0, directionHint: "forward", children: <p>Tab B</p> });
    expect(second.root().classList.contains("is-forward")).toBe(true);

    const third = renderPage({ pageKey: "sibling-a", depth: 1 });
    third.rerenderWith({ pageKey: "sibling-b", depth: 1, children: <p>Sibling B</p> });
    expect(third.root().classList.contains("is-forward")).toBe(true);
  });

  it("updates the active page content when only children change", () => {
    const { root, rerenderWith, enter, exits } = renderPage({ pageKey: "a", depth: 0 });
    rerenderWith({ pageKey: "a", depth: 0, children: <p>Updated</p> });
    expect(root().className).toBe("page-push");
    expect(enter()).toHaveTextContent("Updated");
    expect(exits()).toHaveLength(0);
  });

  it("switches without sliding for a morph", () => {
    const { root, rerenderWith, enter, exits } = renderPage({ pageKey: "card", depth: 1 });
    rerenderWith({ pageKey: "detail", depth: 2, morph: true, children: <p>Detail</p> });
    expect(root().className).toBe("page-push");
    expect(enter()).toHaveTextContent("Detail");
    expect(exits()).toHaveLength(0);
  });

  it("switches in one layer when reduced motion is requested", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    const { root, rerenderWith, enter, exits } = renderPage({ pageKey: "a", depth: 0 });
    rerenderWith({ pageKey: "b", depth: 1, children: <p>B</p> });
    expect(root().className).toBe("page-push");
    expect(enter()).toHaveTextContent("B");
    expect(exits()).toHaveLength(0);
  });

  it("replaces the pending exit layer on rapid navigation", () => {
    const { root, rerenderWith, enter, exits } = renderPage({ pageKey: "a", depth: 0 });
    rerenderWith({ pageKey: "b", depth: 1, children: <p>B</p> });
    expect(exits()).toHaveLength(1);
    rerenderWith({ pageKey: "c", depth: 2, children: <p>C</p> });
    expect(enter()).toHaveTextContent("C");
    expect(exits()).toHaveLength(1);
    expect(exits()[0]).toHaveTextContent("B");
    expect(root().classList.contains("is-forward")).toBe(true);
  });

  it("snapshots covered pages up to the snapshot limit", () => {
    const { rerenderWith } = renderPage({ pageKey: "p0", depth: 0 });
    // Push 14 pages with exit layers in place so the snapshot cap is hit.
    for (let i = 1; i <= 14; i++) {
      rerenderWith({ pageKey: `p${i}`, depth: i, children: <p>{`P${i}`}</p> });
    }
    // Push one more sibling at the same depth: the covered layer is snapshotted.
    rerenderWith({ pageKey: "p14b", depth: 14, children: <p>P14b</p> });
    expect(screen.getByText("P14b")).toBeInTheDocument();
  });

  it("starts a back swipe from the left edge and navigates on release past half", () => {
    const onBack = vi.fn();
    const { root, rerenderWith } = renderPage({ pageKey: "a", depth: 0 });
    rerenderWith({ pageKey: "b", depth: 1, canGoBack: true, onBack, children: <p>B</p> });

    const el = root();
    Object.defineProperty(el, "clientWidth", { value: 400, configurable: true });
    fireEvent.pointerDown(el, { pointerId: 1, button: 0, clientX: 5, clientY: 50 });
    fireEvent.pointerMove(el, { pointerId: 1, clientX: 300, clientY: 50 });
    expect(el.classList.contains("is-swiping")).toBe(true);
    expect(el.querySelector(".page-push-back")).not.toBeNull();
    expect(el.querySelector(".page-push-back-dim")).not.toBeNull();

    fireEvent.pointerUp(el, { pointerId: 1, clientX: 300, clientY: 50 });
    act(() => { vi.advanceTimersByTime(240); });
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("springs back when a back swipe releases early", () => {
    const onBack = vi.fn();
    const { root, rerenderWith } = renderPage({ pageKey: "a", depth: 0 });
    rerenderWith({ pageKey: "b", depth: 1, canGoBack: true, onBack, children: <p>B</p> });

    const el = root();
    Object.defineProperty(el, "clientWidth", { value: 400, configurable: true });
    fireEvent.pointerDown(el, { pointerId: 1, button: 0, clientX: 5, clientY: 50 });
    fireEvent.pointerMove(el, { pointerId: 1, clientX: 50, clientY: 50 });
    fireEvent.pointerUp(el, { pointerId: 1, clientX: 50, clientY: 50 });
    act(() => { vi.advanceTimersByTime(300); });
    expect(onBack).not.toHaveBeenCalled();
    expect(el.querySelector(".page-push-back")).toBeNull();
  });

  it("cancels a swipe on a pointer cancel and on a page change", () => {
    const onBack = vi.fn();
    const { root, rerenderWith } = renderPage({ pageKey: "a", depth: 0 });
    rerenderWith({ pageKey: "b", depth: 1, canGoBack: true, onBack, children: <p>B</p> });

    const el = root();
    Object.defineProperty(el, "clientWidth", { value: 400, configurable: true });
    fireEvent.pointerDown(el, { pointerId: 1, button: 0, clientX: 5, clientY: 50 });
    fireEvent.pointerMove(el, { pointerId: 1, clientX: 300, clientY: 50 });
    fireEvent.pointerCancel(el, { pointerId: 1, clientX: 300, clientY: 50 });
    act(() => { vi.advanceTimersByTime(300); });
    expect(onBack).not.toHaveBeenCalled();

    fireEvent.pointerDown(el, { pointerId: 2, button: 0, clientX: 5, clientY: 50 });
    fireEvent.pointerMove(el, { pointerId: 2, clientX: 300, clientY: 50 });
    rerenderWith({ pageKey: "c", depth: 2, canGoBack: true, onBack, children: <p>C</p> });
    expect(el.classList.contains("is-swiping")).toBe(false);
  });

  it("ignores an edge swipe when back navigation is unavailable", () => {
    const { root, rerenderWith, enter } = renderPage({ pageKey: "a", depth: 0 });
    rerenderWith({ pageKey: "b", depth: 1, children: <p>B</p> });
    const el = root();
    fireEvent.pointerDown(el, { pointerId: 1, button: 0, clientX: 5, clientY: 50 });
    fireEvent.pointerMove(el, { pointerId: 1, clientX: 300, clientY: 50 });
    expect(el.classList.contains("is-swiping")).toBe(false);
    expect(enter()).toHaveTextContent("B");
  });
});
