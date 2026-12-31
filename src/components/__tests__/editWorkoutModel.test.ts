import { describe, expect, it } from "vitest";

import {
  restEnabledOf,
  restSecsOf,
  rirEnabledOf,
} from "../organisms/EditWorkoutView/editWorkoutModel";

describe("editWorkoutModel defaults", () => {
  it("defaults missing or invalid rest seconds to 60 and clamps values", () => {
    expect(restSecsOf(undefined)).toBe(60);
    expect(restSecsOf(null)).toBe(60);
    expect(restSecsOf({})).toBe(60);
    expect(restSecsOf({ restSecs: Number.NaN })).toBe(60);
    expect(restSecsOf({ restSecs: 1 })).toBe(5);
    expect(restSecsOf({ restSecs: 9999 })).toBe(1800);
    expect(restSecsOf({ restSecs: 90.6 })).toBe(91);
  });

  it("defaults restEnabled to true when unset", () => {
    expect(restEnabledOf(undefined)).toBe(true);
    expect(restEnabledOf(null)).toBe(true);
    expect(restEnabledOf({})).toBe(true);
    expect(restEnabledOf({ restEnabled: false })).toBe(false);
    expect(restEnabledOf({ restEnabled: true })).toBe(true);
  });

  it("defaults rirEnabled to false when unset", () => {
    expect(rirEnabledOf(undefined)).toBe(false);
    expect(rirEnabledOf(null)).toBe(false);
    expect(rirEnabledOf({})).toBe(false);
    expect(rirEnabledOf({ rirEnabled: true })).toBe(true);
    expect(rirEnabledOf({ rirEnabled: false })).toBe(false);
  });
});
