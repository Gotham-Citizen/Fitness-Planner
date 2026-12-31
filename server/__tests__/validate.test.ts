import { describe, expect, it } from "vitest";

import { GENDERS, isPositiveNumber, isValidEmail, MAX_WEIGHT } from "../validate";

describe("server validate", () => {
  it("exposes the supported genders and weight cap", () => {
    expect(GENDERS).toEqual(["male", "female", "other"]);
    expect(MAX_WEIGHT).toBe(1500);
  });

  it("validates email addresses", () => {
    expect(isValidEmail("sam@example.com")).toBe(true);
    expect(isValidEmail("a b@example.com")).toBe(false);
    expect(isValidEmail("sam@example")).toBe(false);
    expect(isValidEmail("")).toBe(false);
    expect(isValidEmail(null)).toBe(false);
    expect(isValidEmail(undefined)).toBe(false);
    expect(isValidEmail(123)).toBe(false);
  });

  it("accepts only finite positive numbers below the cap", () => {
    expect(isPositiveNumber(1)).toBe(true);
    expect(isPositiveNumber(1499.9)).toBe(true);
    expect(isPositiveNumber(0)).toBe(false);
    expect(isPositiveNumber(-1)).toBe(false);
    expect(isPositiveNumber(1500)).toBe(false);
    expect(isPositiveNumber(1501)).toBe(false);
    expect(isPositiveNumber(Number.NaN)).toBe(false);
    expect(isPositiveNumber(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isPositiveNumber("100")).toBe(false);
    expect(isPositiveNumber(null)).toBe(false);
    expect(isPositiveNumber(50, 60)).toBe(true);
    expect(isPositiveNumber(60, 60)).toBe(false);
  });
});
