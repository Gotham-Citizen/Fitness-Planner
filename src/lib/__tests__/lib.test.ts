import { describe, expect, it } from "vitest";

import * as lib from "../index";
import { computeRecovery } from "../recovery";
import { classifySets } from "../setValidation";

describe("barrels and entry modules", () => {
it("exposes the public lib API", () => {
    expect(typeof lib.convertWeightValue).toBe("function");
    expect(lib.PRESETS.length).toBeGreaterThan(0);
    expect(classifySets([]).validCount).toBe(0);
    expect(computeRecovery({}).length).toBe(0);
  });
  });
