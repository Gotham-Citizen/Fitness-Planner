import { describe, expect, it } from "vitest";

import {
  DAY_MS,
  filterTrailing,
  inTrailingWindow,
  resolveNowMs,
  trailingCutoffMs,
} from "../timeWindow";

describe("timeWindow", () => {
  it("resolves now values", () => {
    const t = Date.UTC(2026, 0, 10);
    expect(resolveNowMs(t)).toBe(t);
    expect(resolveNowMs(new Date(t))).toBe(t);
    expect(resolveNowMs("2026-01-10T00:00:00Z")).toBe(t);
  });

  it("computes the trailing cutoff", () => {
    expect(trailingCutoffMs(1000, 2)).toBe(1000 - 2 * DAY_MS);
  });

  it("checks membership in a trailing window", () => {
    const now = Date.UTC(2026, 0, 10);
    expect(inTrailingWindow(now - DAY_MS, 0, now)).toBe(true);
    expect(inTrailingWindow(now - DAY_MS, 7, now)).toBe(true);
    expect(inTrailingWindow(now - 8 * DAY_MS, 7, now)).toBe(false);
  });

  it("filters items by timestamp", () => {
    const now = Date.UTC(2026, 0, 10);
    const items = [{ t: now - DAY_MS }, { t: now - 10 * DAY_MS }];
    expect(filterTrailing(items, (i) => i.t, 0, now)).toHaveLength(2);
    expect(filterTrailing(items, (i) => i.t, 7, now)).toHaveLength(1);
    expect(filterTrailing(null, (i: { t: number }) => i.t, 7, now)).toEqual([]);
  });
});

describe("timeWindow trailing filter with missing items", () => {
it("returns an empty array for null items inside a day window", () => {
    expect(filterTrailing(null, () => 0, 7)).toEqual([]);
    expect(filterTrailing(undefined, () => 0, 7)).toEqual([]);
  });
  });
