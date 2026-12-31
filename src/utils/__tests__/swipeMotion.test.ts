import { describe, expect, it } from "vitest";

import { startsInHorizontalScroller, stretchOf } from "../swipeMotion";

describe("swipe detection branches", () => {
  it("startsInHorizontalScroller ignores a non-element target", () => {
    expect(startsInHorizontalScroller(window as never)).toBe(false);
  });

  it("returns zero stretch at rest", () => {
    expect(stretchOf(0, 100)).toBe(0);
  });

  it("handles scroll rails, vertical scrollers and right-edge wheel deltas", () => {
    const rail = document.createElement("div");
    rail.style.overflowX = "scroll";
    rail.style.overflowY = "auto";
    Object.defineProperty(rail, "scrollWidth", { value: 300, configurable: true });
    Object.defineProperty(rail, "clientWidth", { value: 100, configurable: true });
    Object.defineProperty(rail, "scrollHeight", { value: 500, configurable: true });
    Object.defineProperty(rail, "clientHeight", { value: 100, configurable: true });
    rail.scrollLeft = 50;
    expect(startsInHorizontalScroller(rail, 10)).toBe(false);

    Object.defineProperty(rail, "scrollHeight", { value: 100, configurable: true });
    expect(startsInHorizontalScroller(rail, 10)).toBe(true);
    rail.scrollLeft = 200;
    expect(startsInHorizontalScroller(rail, 10)).toBe(false);

    const hidden = document.createElement("div");
    hidden.style.overflowX = "hidden";
    Object.defineProperty(hidden, "scrollWidth", { value: 300, configurable: true });
    Object.defineProperty(hidden, "clientWidth", { value: 100, configurable: true });
    expect(startsInHorizontalScroller(hidden, 10)).toBe(false);
  });
});
