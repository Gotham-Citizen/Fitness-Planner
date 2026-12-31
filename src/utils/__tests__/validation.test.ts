import { describe, expect, it } from "vitest";

import { isValidEmail } from "../validation";

describe("utils", () => {
it("validates emails", () => {
    expect(isValidEmail("sam@example.com")).toBe(true);
    expect(isValidEmail("  sam@example.com ")).toBe(true);
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(isValidEmail(null)).toBe(false);
  });
  });
