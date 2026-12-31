import { fireEvent, render, screen } from "@testing-library/react";
// @ts-expect-error node:fs is available in Vitest's Node runtime (tsconfig app excludes node types).
import { readFileSync } from "node:fs";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PageCarousel } from "../molecules/PageCarousel/PageCarousel";

const carouselCss = readFileSync("src/components/molecules/PageCarousel/PageCarousel.css", "utf8");

const PAGE_WIDTH = 300;

const renderCarousel = ({ children, ...props }: Partial<ComponentProps<typeof PageCarousel>> = {}) => {
  const utils = render(
    <PageCarousel ariaLabel="Slides" pageLabels={["One", "Two", "Three"]} {...props}>
      {children ?? [
        <div key="one">One</div>,
        <div key="two">Two</div>,
        <div key="three">Three</div>,
      ]}
    </PageCarousel>,
  );
  const track = utils.container.querySelector(".page-carousel-track") as HTMLDivElement;
  let scrollLeft = 0;
  Object.defineProperty(track, "clientWidth", { value: PAGE_WIDTH, configurable: true });
  Object.defineProperty(track, "scrollLeft", {
    get: () => scrollLeft,
    set: (value: number) => { scrollLeft = value; },
    configurable: true,
  });
  const scrollTo = vi.fn((options: ScrollToOptions) => {
    scrollLeft = options.left ?? 0;
  });
  Object.defineProperty(track, "scrollTo", { value: scrollTo, configurable: true });
  track.getBoundingClientRect = () => ({
    left: 0, top: 0, width: PAGE_WIDTH, height: 100, right: PAGE_WIDTH, bottom: 100, x: 0, y: 0, toJSON: () => ({}),
  }) as DOMRect;
  return { ...utils, track, scrollTo };
};

const scrollToPage = (track: HTMLDivElement, left: number) => {
  track.scrollLeft = left;
  fireEvent.scroll(track);
};

beforeEach(() => {
  // Run the scroll-sync callback at once and return id 0 so the next scroll still works.
  vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => { cb(0); return 0; }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("PageCarousel", () => {
  it("pages on dot clicks and moves the active state after scroll", () => {
    const { track, scrollTo } = renderCarousel();
    const one = screen.getByRole("button", { name: "One" });
    const three = screen.getByRole("button", { name: "Three" });
    expect(one).toHaveAttribute("aria-current", "true");
    expect(one).toHaveClass("is-active");

    fireEvent.click(three);
    expect(scrollTo).toHaveBeenCalledWith({ left: 2 * PAGE_WIDTH, behavior: "smooth" });
    // The scroll position drives the active dot, not the click itself.
    expect(three).not.toHaveAttribute("aria-current");
    fireEvent.scroll(track);
    expect(three).toHaveAttribute("aria-current", "true");
    expect(three).toHaveClass("is-active");
    expect(one).not.toHaveAttribute("aria-current");

    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    scrollTo.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Two" }));
    expect(scrollTo).toHaveBeenCalledWith({ left: PAGE_WIDTH, behavior: "auto" });
  });

  it("gives every dot a 24x24 CSS hit area and an accessible label", () => {
    const { container } = renderCarousel({ pageLabels: [] });
    const dots = container.querySelectorAll<HTMLButtonElement>(".page-carousel-dot");
    expect(dots).toHaveLength(3);
    dots.forEach((dot) => expect(dot).toHaveAttribute("type", "button"));
    expect(dots[0]).toHaveAttribute("aria-label", "1 / 3");
    expect(dots[2]).toHaveAttribute("aria-label", "3 / 3");

    const rule = /\.page-carousel-dot\s*\{([^}]*)\}/.exec(carouselCss)?.[1] ?? "";
    expect(rule).toMatch(/width:\s*24px/);
    expect(rule).toMatch(/height:\s*24px/);
  });

  it("pages with the left and right arrow keys while the track is focused", () => {
    const { track, scrollTo } = renderCarousel();
    expect(track).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("region", { name: "Slides" })).toHaveAttribute("aria-roledescription", "carousel");

    track.focus();
    expect(fireEvent.keyDown(track, { key: "ArrowRight" })).toBe(false);
    expect(scrollTo).toHaveBeenLastCalledWith({ left: PAGE_WIDTH, behavior: "smooth" });
    fireEvent.scroll(track);
    expect(screen.getByRole("button", { name: "Two" })).toHaveAttribute("aria-current", "true");

    scrollTo.mockClear();
    expect(fireEvent.keyDown(track, { key: "ArrowRight" })).toBe(false);
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 2 * PAGE_WIDTH, behavior: "smooth" });
    fireEvent.scroll(track);

    scrollTo.mockClear();
    expect(fireEvent.keyDown(track, { key: "ArrowLeft" })).toBe(false);
    expect(scrollTo).toHaveBeenLastCalledWith({ left: PAGE_WIDTH, behavior: "smooth" });

    scrollTo.mockClear();
    expect(fireEvent.keyDown(track, { key: "Enter" })).toBe(true);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("syncs the active dot from native scroll and handles touch edge taps", () => {
    const { track, scrollTo } = renderCarousel();
    scrollToPage(track, PAGE_WIDTH);
    expect(screen.getByRole("button", { name: "Two" })).toHaveAttribute("aria-current", "true");
    fireEvent.scroll(track);
    expect(screen.getByRole("button", { name: "Two" })).toHaveAttribute("aria-current", "true");

    // A touch tap on the right outer quarter goes forward.
    fireEvent.pointerDown(track, { pointerType: "touch", clientX: 290, clientY: 50 });
    fireEvent.pointerUp(track, { pointerType: "touch", clientX: 285, clientY: 55 });
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 2 * PAGE_WIDTH, behavior: "smooth" });
    fireEvent.scroll(track);

    scrollTo.mockClear();
    // A touch tap on the left outer quarter goes back.
    fireEvent.pointerDown(track, { pointerType: "touch", clientX: 10, clientY: 50 });
    fireEvent.pointerUp(track, { pointerType: "touch", clientX: 10, clientY: 50 });
    expect(scrollTo).toHaveBeenLastCalledWith({ left: PAGE_WIDTH, behavior: "smooth" });

    scrollTo.mockClear();
    // A drag (more than 10px) is a swipe, not an edge tap.
    fireEvent.pointerDown(track, { pointerType: "touch", clientX: 290, clientY: 50 });
    fireEvent.pointerUp(track, { pointerType: "touch", clientX: 260, clientY: 50 });
    // A tap in the middle does nothing.
    fireEvent.pointerDown(track, { pointerType: "touch", clientX: 150, clientY: 50 });
    fireEvent.pointerUp(track, { pointerType: "touch", clientX: 150, clientY: 50 });
    // A mouse click does not trigger touch edge taps.
    fireEvent.pointerDown(track, { pointerType: "mouse", clientX: 290, clientY: 50 });
    fireEvent.pointerUp(track, { pointerType: "mouse", clientX: 290, clientY: 50 });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("ignores a touch release after the track is gone", () => {
    const { track, unmount } = renderCarousel();
    fireEvent.pointerDown(track, { pointerType: "touch", clientX: 290, clientY: 50 });
    const propsKey = Object.keys(track).find((key) => key.startsWith("__reactProps$"));
    const props = (track as unknown as Record<string, { onPointerUp?: (e: unknown) => void }>)[propsKey!];
    unmount();
    expect(() => props.onPointerUp?.({
      pointerType: "touch",
      clientX: 290,
      clientY: 50,
      target: track,
    })).not.toThrow();
  });

  it("ignores an edge tap on an interactive control inside a page", () => {
    const { scrollTo } = renderCarousel({
      pageLabels: [],
      children: [
        <div key="first"><p>First</p></div>,
        <div key="second"><button type="button">Action</button></div>,
      ],
    });
    const action = screen.getByRole("button", { name: "Action" });
    fireEvent.pointerDown(action, { pointerType: "touch", clientX: 290, clientY: 50 });
    fireEvent.pointerUp(action, { pointerType: "touch", clientX: 290, clientY: 50 });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("renders as a static page with no dots or keyboard paging for one child", () => {
    const { container, track, scrollTo } = renderCarousel({
      pageLabels: [],
      children: <div>Only</div>,
    });
    expect(container.querySelectorAll(".page-carousel-dot")).toHaveLength(0);
    expect(track).not.toHaveAttribute("tabindex");
    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    fireEvent.keyDown(track, { key: "ArrowRight" });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("pages back with the previous chevron", () => {
    const { track, scrollTo } = renderCarousel();
    scrollToPage(track, PAGE_WIDTH);
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior: "smooth" });
  });
});
