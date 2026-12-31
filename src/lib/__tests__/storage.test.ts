import { afterEach, describe, expect, it } from "vitest";

import { loadJsonKey, saveJsonKey } from "../storage";

afterEach(() => {
  localStorage.removeItem("batch1-null");
});

describe("storage", () => {
  it("saves and loads JSON values", () => {
    saveJsonKey("test-key", { a: 1 });
    expect(loadJsonKey("test-key", null)).toEqual({ a: 1 });
  });

  it("returns the fallback for missing or invalid values", () => {
    expect(loadJsonKey("missing-key", "fallback")).toBe("fallback");
    localStorage.setItem("broken-key", "{not-json");
    expect(loadJsonKey("broken-key", "fallback")).toBe("fallback");
    expect(loadJsonKey("test-key", "fallback", (v) => (typeof v === "string" ? v : "validated"))).toBe("validated");
  });

  it("stores an object for nullish values", () => {
    saveJsonKey("null-key", null);
    expect(loadJsonKey("null-key", "fallback")).toEqual({});
  });
});

describe("search and storage branches", () => {
it("loadJsonKey falls back when the stored value is null", () => {
    localStorage.setItem("batch1-null", "null");
    expect(loadJsonKey("batch1-null", "fallback")).toBe("fallback");
  });
  });
