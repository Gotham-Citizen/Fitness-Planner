import { describe, expect, it } from "vitest";

import { clearSwipeSurface, paintSwipeSurface, stretchOf, swipeProgress } from "../swipeMotion";

describe("swipeMotion edge flows", () => {
  it("returns neutral values for zero width and missing surfaces", () => {
    expect(stretchOf(10, 0)).toBe(0);
    expect(stretchOf(Number.NaN, 300)).toBe(0);
    expect(swipeProgress(10, 0)).toBe(0);
    paintSwipeSurface(null);
    clearSwipeSurface(undefined);
    const el = document.createElement("div");
    el.style.setProperty("--swipe-dx", "4px");
    el.style.setProperty("--swipe-stretch", "0.1");
    el.style.setProperty("--swipe-origin", "left center");
    clearSwipeSurface(el);
    expect(el.style.getPropertyValue("--swipe-dx")).toBe("");
    expect(el.style.getPropertyValue("--swipe-stretch")).toBe("");
    expect(el.style.getPropertyValue("--swipe-origin")).toBe("");
  });
});
