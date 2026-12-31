import { describe, expect, it } from "vitest";

import { fromKg, KG_TO_LBS, LBS_TO_KG, parseWeightNumber, toKg } from "../units";

describe("units", () => {
  it("converts lbs to kg and leaves kg alone", () => {
    expect(toKg(100, "kg")).toBe(100);
    expect(toKg(100, "lbs")).toBeCloseTo(100 * LBS_TO_KG, 5);
    expect(toKg(100, "LB")).toBeCloseTo(100 * LBS_TO_KG, 5);
    expect(toKg("50", "kg")).toBe(50);
    expect(toKg(100, null)).toBe(100);
    expect(toKg(100)).toBe(100);
  });

  it("returns null for invalid or non-positive weights", () => {
    expect(toKg(0, "kg")).toBeNull();
    expect(toKg(-5, "kg")).toBeNull();
    expect(toKg("abc", "kg")).toBeNull();
    expect(toKg(null, "kg")).toBeNull();
  });

  it("converts kg to display units and rounds to 0.1", () => {
    expect(fromKg(100, "kg")).toBe(100);
    expect(fromKg(100, "lbs")).toBe(Math.round(100 * KG_TO_LBS * 10) / 10);
    expect(fromKg(0, "kg")).toBeNull();
    expect(fromKg(null, "lbs")).toBeNull();
  });

  it("parses numeric weight strings", () => {
    expect(parseWeightNumber("12.5kg")).toBe(12.5);
    expect(parseWeightNumber(7)).toBe(7);
    expect(parseWeightNumber("nope")).toBeNull();
    expect(parseWeightNumber(undefined)).toBeNull();
  });
});
