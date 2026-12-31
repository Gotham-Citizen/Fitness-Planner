import { describe, expect, it } from "vitest";

import { convertWeightValue } from "../bodyweight";
import { DEFAULT_FORMULA, estimate1RM, FORMULAS, loadAtReps, loadForReps, REP_CAP } from "../onerm";
import { filterTrailing } from "../timeWindow";







describe("onerm part 1", () => {
  describe("onerm edge branches", () => {
it("rejects a formula that yields zero and accepts a one-rep set for loadAtReps", () => {
    const original = FORMULAS.epley;
    try {
      FORMULAS.epley = () => 0;
      expect(estimate1RM(100, 5, "epley")).toBeNull();
    } finally {
      FORMULAS.epley = original;
    }
    expect(loadAtReps(100, 1, 5)).toBeCloseTo(100 / (1 + 5 / 30));
    expect(loadAtReps(100, 5, 5)).toBe(100);
  });
  });
});

describe("onerm part 2", () => {
  describe("lib coverage edges", () => {
it("covers onerm, timeWindow and bodyweight edges", () => {
    expect(loadAtReps(100, 5, 8)).toBeGreaterThan(0);
    expect(loadAtReps(100, 10, 8)).toBe(100);
    expect(filterTrailing(null, () => 0, 0)).toEqual([]);
    expect(filterTrailing([1], () => 0, 1)).toEqual([]);
    expect(convertWeightValue("10", "kg", "lbs")).toBe("22");
    expect(convertWeightValue("10", "kg", "kg")).toBe("10");
    expect(convertWeightValue("bad", "kg", "lbs")).toBe("bad");
  });
  });
});

describe("onerm part 3", () => {
  describe("onerm", () => {
  it("returns the weight itself for a single rep", () => {
    expect(estimate1RM(100, 1)).toBe(100);
  });

  it("uses Epley by default and rounds to 0.1", () => {
    const expected = Math.round(100 * (1 + 5 / 30) * 10) / 10;
    expect(estimate1RM(100, 5)).toBe(expected);
    expect(estimate1RM(100, 5, "unknown-formula")).toBe(expected);
  });

  it("supports the other formulas", () => {
    const brzycki = Math.round(FORMULAS.brzycki(100, 5) * 10) / 10;
    const lombardi = Math.round(FORMULAS.lombardi(100, 5) * 10) / 10;
    expect(estimate1RM(100, 5, "brzycki")).toBe(brzycki);
    expect(estimate1RM(100, 5, "lombardi")).toBe(lombardi);
    expect(DEFAULT_FORMULA).toBe("epley");
  });

  it("rejects invalid input and reps past the cap", () => {
    expect(estimate1RM(0, 5)).toBeNull();
    expect(estimate1RM("bad", 5)).toBeNull();
    expect(estimate1RM(100, 0)).toBeNull();
    expect(estimate1RM(100, REP_CAP + 1)).toBeNull();
  });

  it("reverses Epley with loadForReps", () => {
    expect(loadForReps(120, 1)).toBe(120);
    expect(loadForReps(120, 6)).toBeCloseTo(120 / (1 + 6 / 30), 5);
  });

  it("reads load at reps and returns null for invalid input", () => {
    expect(loadAtReps(80, 10, 5)).toBe(80);
    expect(loadAtReps(100, 1, 5)).toBeCloseTo(loadForReps(100, 5), 5);
    expect(loadAtReps(100, null, 5)).toBeNull();
    expect(loadAtReps(0, 5, 5)).toBeNull();
  });
});
});
