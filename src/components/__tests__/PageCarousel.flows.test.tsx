import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PageCarousel } from "../molecules/PageCarousel/PageCarousel";

let frames: FrameRequestCallback[] = [];

beforeEach(() => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
    frames.push(cb);
    return frames.length;
  }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("PageCarousel flows", () => {
  it("guards a zero-width track, throttles scroll sync and cancels frames on unmount", () => {
    const { container, unmount } = render(
      <PageCarousel ariaLabel="Slides" pageLabels={["One", "Two"]}>
        <div>One</div>
        <div>Two</div>
      </PageCarousel>,
    );
    const track = container.querySelector(".page-carousel-track") as HTMLDivElement;
    const scrollTo = vi.fn();
    Object.defineProperty(track, "scrollTo", { value: scrollTo, configurable: true });

    fireEvent.scroll(track);
    fireEvent.scroll(track);
    expect(frames).toHaveLength(1);
    const cb = frames[0];
    frames = [];
    cb(0);
    expect(container.querySelector(".page-carousel-dot.is-active")).toHaveAttribute("aria-current", "true");

    // Zero-width track: paging and scroll sync both bail out.
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(scrollTo).not.toHaveBeenCalled();

    // A pending scroll frame is cancelled on unmount.
    fireEvent.scroll(track);
    expect(frames).toHaveLength(1);
    unmount();
    expect(cancelAnimationFrame).toHaveBeenCalled();
  });

  it("pages forward with the next chevron when the track has a width", () => {
    const { container } = render(
      <PageCarousel ariaLabel="Slides" pageLabels={["One", "Two"]}>
        <div>One</div>
        <div>Two</div>
      </PageCarousel>,
    );
    const track = container.querySelector(".page-carousel-track") as HTMLDivElement;
    Object.defineProperty(track, "clientWidth", { value: 300, configurable: true });
    const scrollTo = vi.fn();
    Object.defineProperty(track, "scrollTo", { value: scrollTo, configurable: true });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(scrollTo).toHaveBeenCalledWith({ left: 300, behavior: "smooth" });
  });
});
