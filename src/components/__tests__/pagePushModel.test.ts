import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cloneForPreview } from "../atoms/PagePush/pagePushModel";

import { prefersReducedMotion } from "../../utils/motion";

const buildPage = () => {
  const page = document.createElement("div");
  page.id = "page-1";
  page.innerHTML = [
    '<section id="inner"><p id="para">Text</p></section>',
    "<div class=\"morph-card\" style=\"view-transition-name: card-1\"></div>",
    '<div class="staggered-entry"></div>',
    "<video autoplay loop></video>",
  ].join("");
  document.body.append(page);
  return page;
};

let pauseVideo: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  // jsdom has no media engine; the clone only needs the call to happen.
  pauseVideo = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("cloneForPreview", () => {
  it("copies the page without any ids", () => {
    const page = buildPage();
    const clone = cloneForPreview(page);

    expect(clone.id).toBe("");
    expect(clone.querySelectorAll("[id]")).toHaveLength(0);
    expect(clone.querySelector("#para")).toBeNull();
    expect(clone.textContent).toBe("Text");
  });

  it("leaves the original page untouched", () => {
    const page = buildPage();
    cloneForPreview(page);

    expect(page.id).toBe("page-1");
    expect(page.querySelectorAll("[id]")).toHaveLength(2);
  });

  it("clears view-transition names and entry animations", () => {
    const page = buildPage();
    const clone = cloneForPreview(page);

    const morph = clone.querySelector<HTMLElement>(".morph-card");
    expect(morph?.style.getPropertyValue("view-transition-name")).toBe("");
    expect(page.querySelector<HTMLElement>(".morph-card")?.style.getPropertyValue("view-transition-name")).toBe("card-1");
    const entry = clone.querySelector<HTMLElement>(".staggered-entry");
    expect(entry?.style.animation).toBe("none");
  });

  it("silences and pauses videos so a preview never plays audio", () => {
    const page = buildPage();
    const clone = cloneForPreview(page);

    const video = clone.querySelector("video");
    expect(video?.autoplay).toBe(false);
    expect(video?.hasAttribute("autoplay")).toBe(false);
    expect(video?.muted).toBe(true);
    expect(video?.hasAttribute("muted")).toBe(true);
    expect(pauseVideo).toHaveBeenCalledTimes(1);
  });
});

describe("prefersReducedMotion", () => {
  it("reports the media query result", () => {
    const matchMedia = vi.fn(() => ({ matches: true }));
    vi.stubGlobal("matchMedia", matchMedia);

    expect(prefersReducedMotion()).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");

    matchMedia.mockReturnValue({ matches: false } as MediaQueryList);
    expect(prefersReducedMotion()).toBe(false);
  });

  it("is false when matchMedia is unavailable", () => {
    vi.stubGlobal("matchMedia", undefined);
    expect(prefersReducedMotion()).toBe(false);
  });
});
