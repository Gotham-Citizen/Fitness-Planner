import { describe, expect, it } from "vitest";

import { deltaColor, formatWeighInDate, pointsInRange, toDateInputValue,weeklyGroups, weighInPoints } from "../bodyweightChart";

const loggedAt = "2026-01-04T08:00:00Z";

const weighIns = [
  { weight: 72, unit: "kg" as const, loggedAt: "2026-01-04T08:00:00Z" },
  { weight: 71, unit: "kg" as const, loggedAt: "2026-01-06T08:00:00Z" },
  { weight: 70, unit: "kg" as const, loggedAt: "2026-01-12T08:00:00Z" },
  { weight: 200, unit: "kg" as const, loggedAt: "bad-date" },
  { weight: 0, unit: "kg" as const, loggedAt: "2026-01-12T08:00:00Z" },
];





describe("bodyweightChart part 1", () => {
  describe("baseline restore: bodyweight chart tiny weights", () => {
it("drops weigh-ins whose display value rounds to zero", () => {
    const tiny = [{ weight: 0.01, unit: "kg", loggedAt: "2026-01-04T08:00:00Z" }];
    expect(weighInPoints(tiny, "kg")).toEqual([]);
    expect(weeklyGroups(tiny, "kg")).toEqual([]);
  });
  });
});

describe("bodyweightChart part 2", () => {
  describe("bodyweightChart default fields and invalid rows", () => {
  it("defaults missing units to kg and drops rows without dates", () => {
    expect(weighInPoints([{ weight: 70, loggedAt }, { weight: 70, unit: "kg" }])).toEqual([
      { t: Date.parse(loggedAt), y: 70 },
    ]);
  });

  it("handles missing collections and default units", () => {
    expect(weeklyGroups(null)).toEqual([]);
    const groups = weeklyGroups([{ weight: 70, loggedAt }, { weight: 70, unit: "kg" }]);
    expect(groups).toHaveLength(1);
    expect(groups[0].avg).toBe(70);
  });

  it("formats weigh-in dates without an explicit locale", () => {
    expect(formatWeighInDate(loggedAt)).toContain("2026");
  });
});
});

describe("bodyweightChart part 3", () => {
  describe("bodyweightChart", () => {
  it("builds sorted chart points and drops invalid rows", () => {
    const points = weighInPoints(weighIns, "kg");
    expect(points).toHaveLength(3);
    expect(points[0].t).toBeLessThanOrEqual(points[1].t);
    expect(weighInPoints(null)).toEqual([]);
  });

  it("filters points by trailing range", () => {
    const points = weighInPoints(weighIns, "kg");
    const now = new Date("2026-01-13T08:00:00Z").getTime();
    expect(pointsInRange(points, 5, now)).toHaveLength(1);
    expect(pointsInRange(points, 0, now)).toHaveLength(3);
  });

  it("groups weigh-ins by week, newest first, with deltas", () => {
    const groups = weeklyGroups(weighIns, "kg");
    expect(groups.length).toBeGreaterThanOrEqual(2);
    expect(groups[0].key > groups[1].key).toBe(true);
    expect(groups[0].delta).not.toBeNull();
    expect(groups[groups.length - 1].delta).toBeNull();
    expect(groups[0].entries[0].t).toBeGreaterThanOrEqual(groups[0].entries[groups[0].entries.length - 1].t);
  });

  it("colors deltas", () => {
    expect(deltaColor(null)).toBe("inherit");
    expect(deltaColor(0)).toBe("inherit");
    expect(deltaColor(1)).toBe("var(--accent)");
    expect(deltaColor(-1)).toBe("var(--danger)");
  });

  it("formats weigh-in dates and date input values", () => {
    expect(formatWeighInDate(null)).toBe("—");
    expect(formatWeighInDate("bad")).toBe("—");
    expect(formatWeighInDate("2026-01-04T12:00:00Z", "en-US")).toContain("2026");
    expect(toDateInputValue("bad")).toBe("");
    expect(toDateInputValue("2026-01-04T12:00:00")).toBe("2026-01-04");
    expect(toDateInputValue()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
});
