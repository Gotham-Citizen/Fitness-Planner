import { describe, expect, it } from "vitest";

import { effortColor, effortDisplayValue, effortDisplayValueOfSet, effortFeel,effortFeelKey, effortHistogram, effortScaleLabel, effortScaleOf, effortSummary, effortTagForSet, effortWeeks, hasEffort, isRirEligible, resolveShowEffort, rirBand, rirOf, rirToRpe, rpeToRir, sessionEffortBadge } from "../effort";

import type {  SessionLike } from "../../types/index";

describe("effort (part 1)", () => {
const sessions: SessionLike[] = [
  {
    completedAt: "2026-01-05T10:00:00",
    sets: [
      { reps: 10, rir: 1 },
      { reps: 8, rir: 2 },
      { reps: 5, rir: 0, effortScale: "rpe" },
      { reps: 12, rir: null },
      { reps: 0, rir: 1 },
    ],
  },
  {
    completedAt: "2026-01-07T10:00:00",
    sets: [{ reps: 6, rir: 3 }, { reps: 6, rir: 4 }],
  },
];

describe("effort", () => {
  it("converts between RIR and RPE", () => {
    expect(rirToRpe(2)).toBe(8);
    expect(rpeToRir(8)).toBe(2);
    expect(rirToRpe(null)).toBeNull();
    expect(rpeToRir("bad")).toBeNull();
  });

  it("reads a set's RIR and scale", () => {
    expect(rirOf({ rir: 0 })).toBe(0);
    expect(rirOf({ rir: "2.5" })).toBe(2.5);
    expect(rirOf({ rir: null })).toBeNull();
    expect(rirOf({ rir: 12 })).toBeNull();
    expect(effortScaleOf({ effort_scale: "rpe" })).toBe("rpe");
    expect(effortScaleOf({})).toBe("rir");
  });

  it("formats display values and tags per scale", () => {
    expect(effortDisplayValue(2, "rpe")).toBe(8);
    expect(effortDisplayValue(2, "rir")).toBe(2);
    expect(effortDisplayValue(null, "rpe")).toBeNull();
    expect(effortDisplayValueOfSet({ rir: 1, effortScale: "rpe" })).toBe(9);
    expect(effortScaleLabel("rpe")).toBe("RPE");
    expect(effortScaleLabel("rir")).toBe("RIR");
    expect(effortTagForSet({ rir: 1, effortScale: "rpe" })).toBe("RPE 9");
    expect(effortTagForSet({ rir: 2 })).toBe("RIR 2");
    expect(effortTagForSet({})).toBeNull();
  });

  it("maps RIR to bands, colors and feelings", () => {
    expect(rirBand(null)).toBeNull();
    expect(rirBand(0)).toBe(0);
    expect(rirBand(4)).toBe(5);
    expect(rirBand(9)).toBe(5);
    expect(effortColor(null)).toBeNull();
    expect(effortColor(1)).toBe("var(--recovering)");
    expect(effortFeelKey(1)).toBe("effortFeel.one");
    expect(effortFeelKey(null)).toBeNull();
  });

  it("summarizes effort for one session badge", () => {
    expect(sessionEffortBadge(null)).toBeNull();
    const rirBadge = sessionEffortBadge([{ rir: 1 }, { rir: 3 }]);
    expect(rirBadge).toEqual({ rated: 2, scale: "RIR", avg: 2, text: "RIR 2" });
    const rpeBadge = sessionEffortBadge([{ rir: 1, effortScale: "rpe" }, { rir: 2, effortScale: "rpe" }]);
    expect(rpeBadge?.scale).toBe("RPE");
    expect(rpeBadge?.text).toBe("RPE 8.5");
  });

  it("summarizes effort across sessions", () => {
    const summary = effortSummary(sessions);
    expect(summary.done).toBe(6);
    expect(summary.rated).toBe(5);
    expect(summary.coverage).toBeCloseTo(5 / 6, 5);
    expect(summary.avg).toBe(2);
    expect(summary.hardPct).toBeCloseTo(4 / 5, 5);

    const small = effortSummary([{ completedAt: "2026-01-05T10:00:00", sets: [{ reps: 5, rir: 1 }] }]);
    expect(small.avg).toBeNull();
    expect(small.hardPct).toBeNull();
  });

  it("detects whether effort exists and is eligible", () => {
    expect(hasEffort(sessions)).toBe(true);
    expect(hasEffort([{ sets: [{ rir: 1 }] }])).toBe(false);
    expect(isRirEligible(null)).toBe(false);
    expect(isRirEligible({ category: "cardio", name: "Run" })).toBe(false);
    expect(isRirEligible({ category: "chest", name: "Chest Stretch" })).toBe(false);
    expect(isRirEligible({ category: "chest", name: "Bench Press" })).toBe(true);
    expect(resolveShowEffort({ rirEnabled: true, name: "Bench Press" }, [])).toBe(true);
    expect(resolveShowEffort({ rirEnabled: true, category: "cardio" }, [])).toBe(false);
    expect(resolveShowEffort(undefined, [{ rir: 2 }])).toBe(true);
    expect(resolveShowEffort(undefined, [{ rir: null }])).toBe(false);
  });

  it("groups rated sets by week and drops weeks with one rated set", () => {
    const weeks = effortWeeks(sessions);
    expect(weeks).toHaveLength(1);
    expect(weeks[0].n).toBe(5);
    expect(weeks[0].sets).toBe(6);
    expect(weeks[0].rir).toBe(2);
  });

  it("builds the RIR histogram", () => {
    const bins = effortHistogram(sessions);
    expect(bins).toHaveLength(5);
    expect(bins[0]).toMatchObject({ rir: 0, n: 1, tail: false });
    expect(bins[1]).toMatchObject({ rir: 1, n: 1 });
    expect(bins[2]).toMatchObject({ rir: 2, n: 1 });
    expect(bins[3]).toMatchObject({ rir: 3, n: 1 });
    expect(bins[4]).toMatchObject({ rir: 4, n: 1, tail: true });
    expect(bins[0].pct).toBeCloseTo(0.2, 5);
  });
});
});

describe("effort (part 2)", () => {
const sessions = (value: unknown): SessionLike[] => value as SessionLike[];

describe("lib coverage edges", () => {
it("covers effort sentinels and missing sets", () => {
    expect(rpeToRir(null)).toBeNull();
    expect(effortFeel(1)).toContain("One more rep");
    expect(effortFeel(null)).toBeNull();
    expect(effortTagForSet({ rir: 4 })).toBe("RIR 4");
    const emptySets = sessions([{ completedAt: "2026-01-05T10:00:00Z", sets: undefined }]);
    expect(effortSummary(emptySets).done).toBe(0);
    expect(hasEffort(emptySets)).toBe(false);
    expect(effortSummary(sessions([{ completedAt: "2026-01-05T10:00:00Z", sets: [null, { reps: 5, rir: 2 }] }])).done).toBe(1);
    expect(isRirEligible({ category: "chest", name: null })).toBe(true);
    expect(resolveShowEffort(null, undefined)).toBe(false);
  });
  });
});
