import { describe, expect, it } from "vitest";

import {
  BODYWEIGHT_FALLBACK_KG,
  convertWeightValue,
  fromKg,
  isValidBodyweight,
  profileBodyweightKg,
  sessionBodyweightKg,
  toKg,
} from "../bodyweight";

describe("bodyweight", () => {
  it("re-exports unit conversion and keeps the fallback constant", () => {
    expect(BODYWEIGHT_FALLBACK_KG).toBe(75);
    expect(toKg(100, "lbs")).toBeCloseTo(45.3592, 4);
    expect(fromKg(100, "lbs")).toBeGreaterThan(220);
  });

  it("reads the profile bodyweight in kg", () => {
    expect(profileBodyweightKg(null)).toBeNull();
    expect(profileBodyweightKg({ bodyweight: 70, bodyweightUnit: "kg" })).toBe(70);
    expect(profileBodyweightKg({ bodyweight: 154.3, bodyweightUnit: "lbs" })).toBeCloseTo(70, 0);
    expect(profileBodyweightKg({ bodyweight: null })).toBeNull();
  });

  it("prefers the stamped session bodyweight, then the profile", () => {
    expect(sessionBodyweightKg({ bodyweight: 80, bodyweightUnit: "kg" }, 70)).toBe(80);
    expect(sessionBodyweightKg({}, 70)).toBe(70);
    expect(sessionBodyweightKg(null, null)).toBeNull();
    expect(sessionBodyweightKg({}, 0)).toBeNull();
  });

  it("validates bodyweight values", () => {
    expect(isValidBodyweight(70)).toBe(true);
    expect(isValidBodyweight("70")).toBe(true);
    expect(isValidBodyweight(20)).toBe(false);
    expect(isValidBodyweight(400)).toBe(false);
    expect(isValidBodyweight("abc")).toBe(false);
  });

  it("converts form values between units", () => {
    expect(convertWeightValue("70", "kg", "kg")).toBe("70");
    expect(convertWeightValue("", "kg", "lbs")).toBe("");
    expect(convertWeightValue("abc", "kg", "lbs")).toBe("abc");
    expect(Number(convertWeightValue("70", "kg", "lbs"))).toBeCloseTo(154.3, 0);
  });
});
