import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { parseWeightInput } from "../organisms/WorkoutSessionView/weightInput";

import "../../utils/i18n";

const matchMediaStub = (matches: boolean) => () => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});





describe("weightInput part 1", () => {
  describe("parseWeightInput branch gaps", () => {
it("handles empty values, units and overflow", () => {
    expect(parseWeightInput(null)).toEqual({ ok: true, weight: null, weightUnit: null });
    expect(parseWeightInput(undefined)).toEqual({ ok: true, weight: null, weightUnit: null });
    expect(parseWeightInput("   ")).toEqual({ ok: true, weight: null, weightUnit: null });
    expect(parseWeightInput("")).toEqual({ ok: true, weight: null, weightUnit: null });
    expect(parseWeightInput("abc")).toEqual({ ok: false });
    expect(parseWeightInput("9".repeat(400))).toEqual({ ok: false });
    expect(parseWeightInput("110 lbs")).toEqual({ ok: true, weight: 110, weightUnit: "lbs" });
    expect(parseWeightInput("50kg")).toEqual({ ok: true, weight: 50, weightUnit: "kg" });
    expect(parseWeightInput(70)).toEqual({ ok: true, weight: 70, weightUnit: null });
    expect(parseWeightInput("85")).toEqual({ ok: true, weight: 85, weightUnit: null });
  });
  });
});

describe("weightInput part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(matchMediaStub(true)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

  describe("parseWeightInput unit suffixes", () => {
it("accepts every unit spelling and a trailing dot", () => {
    expect(parseWeightInput("70 lb")).toEqual({ ok: true, weight: 70, weightUnit: "lbs" });
    expect(parseWeightInput("70 kgs")).toEqual({ ok: true, weight: 70, weightUnit: "kg" });
    expect(parseWeightInput("70LBS")).toEqual({ ok: true, weight: 70, weightUnit: "lbs" });
    expect(parseWeightInput(" 85. ")).toEqual({ ok: true, weight: 85, weightUnit: null });
    expect(parseWeightInput(".5")).toEqual({ ok: true, weight: 0.5, weightUnit: null });
    expect(parseWeightInput("1.25 kg")).toEqual({ ok: true, weight: 1.25, weightUnit: "kg" });
  });
  });
});

describe("weightInput part 3", () => {
  describe("parseWeightInput", () => {
  it("treats blank values as cleared weight", () => {
    expect(parseWeightInput(null)).toEqual({ ok: true, weight: null, weightUnit: null });
    expect(parseWeightInput(undefined)).toEqual({ ok: true, weight: null, weightUnit: null });
    expect(parseWeightInput("")).toEqual({ ok: true, weight: null, weightUnit: null });
    expect(parseWeightInput("   ")).toEqual({ ok: true, weight: null, weightUnit: null });
  });

  it("parses units and rejects invalid or non-finite input", () => {
    expect(parseWeightInput("50kg")).toEqual({ ok: true, weight: 50, weightUnit: "kg" });
    expect(parseWeightInput("50kgs")).toEqual({ ok: true, weight: 50, weightUnit: "kg" });
    expect(parseWeightInput("110 lbs")).toEqual({ ok: true, weight: 110, weightUnit: "lbs" });
    expect(parseWeightInput("175lb")).toEqual({ ok: true, weight: 175, weightUnit: "lbs" });
    expect(parseWeightInput("85")).toEqual({ ok: true, weight: 85, weightUnit: null });
    expect(parseWeightInput("barbell")).toEqual({ ok: false });
    expect(parseWeightInput("9".repeat(400))).toEqual({ ok: false });
  });
});
});
