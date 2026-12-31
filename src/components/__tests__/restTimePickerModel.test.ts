import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildValues, nearestIndex } from "../molecules/RestTimePicker/restTimePickerModel";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("restTimePickerModel branches", () => {
it("returns index 0 for non-finite values and keeps min when no value fits", () => {
    expect(nearestIndex([30, 60, 90], "abc")).toBe(0);
    expect(nearestIndex([30, 60, 90], undefined)).toBe(0);
    expect(nearestIndex([30, 60, 90], Infinity)).toBe(0);
    expect(nearestIndex([30, 60, 90], 58)).toBe(1);
    expect(buildValues(5, 1, 10)).toEqual([5]);
    expect(buildValues(30, 60, 15)).toEqual([30, 45, 60]);
  });
  });
