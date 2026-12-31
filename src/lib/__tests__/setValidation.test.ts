import { describe, expect, it } from "vitest";

import { classifySets, hasReps, hasWeight, isEmptySet, isInvalidSet } from "../setValidation";

describe("setValidation", () => {
  it("checks reps and weight", () => {
    expect(hasReps({ reps: 8 })).toBe(true);
    expect(hasReps({ reps: "5" })).toBe(true);
    expect(hasReps({ reps: 0 })).toBe(false);
    expect(hasReps(null)).toBe(false);
    expect(hasWeight({ weight: 20 })).toBe(true);
    expect(hasWeight({ weight: "0" })).toBe(false);
    expect(hasWeight({ weight: "" })).toBe(false);
  });

  it("classifies empty and invalid sets", () => {
    expect(isEmptySet({})).toBe(true);
    expect(isEmptySet({ reps: 5 })).toBe(false);
    expect(isInvalidSet({ weight: 20 })).toBe(true);
    expect(isInvalidSet({ weight: 20, reps: 5 })).toBe(false);
  });

  it("groups ids by outcome and counts valid sets", () => {
    const result = classifySets([
      { id: "a", reps: 5 },
      { id: "b", weight: 10 },
      { id: "c" },
      { id: "d", reps: 0, weight: 20 },
      { reps: 3 },
    ]);
    expect(result.validCount).toBe(2);
    expect(result.invalidIds).toEqual(["b", "d"]);
    expect(result.emptyIds).toEqual(["c"]);
    expect(classifySets(null)).toEqual({ invalidIds: [], emptyIds: [], validCount: 0 });
  });
});
