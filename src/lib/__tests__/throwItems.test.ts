import { describe, expect, it } from "vitest";

import { clampThrowCount, MAX_THROW_COUNT, THROW_ITEMS, THROW_TYPES, throwItem } from "../throwItems";

describe("throwItems", () => {
  it("exposes the catalogue and types", () => {
    expect(THROW_TYPES).toEqual(["egg", "tomato", "rose", "cabbage"]);
    expect(THROW_ITEMS.egg.emoji).toBe("🥚");
  });

  it("clamps throw counts to 1..20", () => {
    expect(clampThrowCount(0)).toBe(1);
    expect(clampThrowCount(5)).toBe(5);
    expect(clampThrowCount(999)).toBe(MAX_THROW_COUNT);
    expect(clampThrowCount("abc")).toBe(1);
    expect(clampThrowCount(3.9)).toBe(3);
  });

  it("resolves items and falls back to the egg", () => {
    expect(throwItem("rose").name).toBe("rose");
    expect(throwItem("unknown").name).toBe("egg");
  });
});
