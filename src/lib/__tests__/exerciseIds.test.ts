import { describe, expect, it } from "vitest";

import { buildExerciseMeta, keyVariants, lookupExercise } from "../exerciseIds";

describe("exerciseIds", () => {
  it("builds key variants for padded ids", () => {
    expect(keyVariants(null)).toEqual(["null"]);
    const variants = keyVariants("0025");
    expect(variants).toContain("0025");
    expect(variants).toContain("25");
    expect(variants).toContain(25);
    expect(keyVariants("ex_25")).toContain("ex_25");
  });

  it("builds a metadata map keyed by every variant", () => {
    const meta = buildExerciseMeta([{ id: "0025", name: "Bench" }, { id: 25, name: "Other" }]);
    expect(lookupExercise(meta, "25")?.name).toBe("Bench");
    expect(lookupExercise(meta, 25)?.name).toBe("Bench");
    expect(lookupExercise(meta, "0025")?.name).toBe("Bench");
    expect(lookupExercise(meta, "missing")).toBeUndefined();
  });

  it("handles empty input", () => {
    expect(buildExerciseMeta().size).toBe(0);
    expect(buildExerciseMeta(null as unknown as [])).toBeDefined();
  });
});
