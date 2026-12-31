import { describe, expect, it } from "vitest";

import { startOfWeekSundayMs, weekKeySunday } from "../dates";

describe("dates", () => {
  it("walks back to the Sunday that starts the week", () => {
    // Wed 7 Jan 2026 → Sun 4 Jan 2026, at local midnight.
    const start = new Date(startOfWeekSundayMs(new Date(2026, 0, 7, 15, 30).getTime()));
    expect(start.getDay()).toBe(0);
    expect(start.getFullYear()).toBe(2026);
    expect(start.getMonth()).toBe(0);
    expect(start.getDate()).toBe(4);
    expect(start.getHours()).toBe(0);
    expect(start.getMinutes()).toBe(0);
    expect(start.getSeconds()).toBe(0);
  });

  it("keeps a Sunday on the same day", () => {
    const sunday = new Date(2026, 0, 4, 22, 0);
    const start = new Date(startOfWeekSundayMs(sunday.getTime()));
    expect(start.getDate()).toBe(4);
  });

  it("formats the week key as YYYY-MM-DD", () => {
    expect(weekKeySunday("2026-01-07T12:00:00")).toBe("2026-01-04");
    expect(weekKeySunday(new Date(2026, 0, 10))).toBe("2026-01-04");
    expect(weekKeySunday(new Date(2026, 0, 7).getTime())).toBe("2026-01-04");
  });

  it("pads a single-digit month and day", () => {
    // Wed 9 Sep 2026 → Sun 6 Sep 2026.
    expect(weekKeySunday(new Date(2026, 8, 9))).toBe("2026-09-06");
  });

  it("crosses the new year correctly", () => {
    // Thu 1 Jan 2026 → Sun 28 Dec 2025.
    expect(weekKeySunday("2026-01-01T09:00:00")).toBe("2025-12-28");
  });

  it("returns null for an invalid date", () => {
    expect(weekKeySunday("not a date")).toBeNull();
    expect(weekKeySunday(new Date(Number.NaN))).toBeNull();
  });
});
