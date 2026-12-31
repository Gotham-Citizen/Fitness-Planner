import { describe, expect, it } from "vitest";

import * as utils from "../index";

describe("barrels and entry modules", () => {
it("exposes the public utils API", () => {
    expect(typeof utils.isValidEmail).toBe("function");
    expect(typeof utils.formatLongDate).toBe("function");
    expect(typeof utils.parseFriendCode).toBe("function");
    expect(typeof utils.normalizeLang).toBe("function");
  });
  });
