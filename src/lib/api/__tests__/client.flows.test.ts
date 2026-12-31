import { describe, expect, it } from "vitest";

import { readErrorBody } from "../client";

describe("api client flows", () => {
  it("returns an empty error body for non-object payloads", () => {
    expect(readErrorBody(null)).toEqual({});
    expect(readErrorBody(undefined)).toEqual({});
    expect(readErrorBody("nope")).toEqual({});
    expect(readErrorBody(42)).toEqual({});
  });
});
