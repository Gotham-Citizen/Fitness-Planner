import { afterEach, describe, expect, it, vi } from "vitest";

import { formatDateTime, formatLongDate } from "../format";

vi.mock("jsqr", () => ({ default: vi.fn(() => ({ data: "fp-xyz" })) }));

const originalCreateObjectURL = URL.createObjectURL;

const originalRevokeObjectURL = URL.revokeObjectURL;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  Object.defineProperty(URL, "createObjectURL", {
    value: originalCreateObjectURL,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    value: originalRevokeObjectURL,
    configurable: true,
    writable: true,
  });
});

describe("format default locale branches", () => {
it("formats dates without an explicit locale", () => {
    expect(formatDateTime("2026-01-05T12:00:00Z")).toContain("2026");
    expect(formatLongDate("2026-01-05T12:00:00Z")).toContain("2026");
  });
  });

describe("utils", () => {
it("formats dates safely", () => {
    expect(formatLongDate(null)).toBe("—");
    expect(formatLongDate("bad")).toBe("—");
    expect(formatLongDate("2026-01-05T12:00:00Z", "en-US")).toContain("2026");
    expect(formatDateTime("2026-01-05T12:00:00Z", "en-US")).toContain("2026");
  });
  });
