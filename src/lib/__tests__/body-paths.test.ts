import { describe, expect, it } from "vitest";

import bodyPaths from "../body-paths";

describe("barrels and entry modules", () => {
it("loads the body-paths geometry", () => {
    expect(bodyPaths.male.front.vb).toBeTruthy();
    expect(Object.keys(bodyPaths)).toEqual(["male", "female"]);
  });
  });
