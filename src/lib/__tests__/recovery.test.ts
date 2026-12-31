import { describe, expect, it } from "vitest";

import { fatigueOf, strengthMetaOf, strengthOf } from "../recovery";
import {
  computeRecovery,
  emptyMuscleMap,
  epley1RM,
  loadKgFor,
  session1RMs,
  sessionStartMs,
  sessionTonnages,
} from "../recoveryCompute";

import type { Exercise, SessionLike, SetLike } from "../../types/index"

const bench = { id: "1", name: "Bench", target: "chest", category: "chest", equipment: "barbell" } as Exercise;
const pushup = { id: "2", name: "Push Up", target: "chest", category: "chest", equipment: "body weight" } as Exercise;
const exercises = [bench, pushup];

const now = Date.UTC(2026, 0, 14, 12);
const sessions: SessionLike[] = [
  {
    id: "s1",
    startedAt: new Date(now - 12 * 3600000).toISOString(),
    completedAt: new Date(now - 11 * 3600000).toISOString(),
    bodyweight: 70,
    bodyweightUnit: "kg",
    sets: [
      { exercise_id: "1", reps: 8, weight: 80, weight_unit: "kg" },
      { exercise_id: "2", reps: 10, weight: 0, weight_unit: "kg" },
      { exercise_id: "missing", reps: 5, weight: 20, weight_unit: "kg" },
    ],
  },
];

describe("recovery", () => {
  it("computes per-target recovery rows", () => {
    const rows = computeRecovery({ exercises, allSessions: sessions, now });
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("chest");
    expect(rows[0].setCount).toBe(2);
    expect(rows[0].percent).toBeLessThan(100);
    expect(rows[0].state).toBe("recovering");
  });

  it("shows untrained targets as recovered", () => {
    const rows = computeRecovery({ exercises, allSessions: [], now });
    expect(rows[0].percent).toBe(100);
    expect(rows[0].state).toBe("recovered");
  });

  it("ignores old, future and incomplete sessions", () => {
    const old: SessionLike = {
      completedAt: new Date(now - 100 * 3600000).toISOString(),
      sets: [{ exercise_id: "1", reps: 8, weight: 80, weight_unit: "kg" }],
    };
    const future: SessionLike = {
      completedAt: new Date(now + 3600000).toISOString(),
      sets: [{ exercise_id: "1", reps: 8, weight: 80, weight_unit: "kg" }],
    };
    const incomplete: SessionLike = { sets: [{ exercise_id: "1", reps: 8, weight: 80, weight_unit: "kg" }] };
    const rows = computeRecovery({ exercises, allSessions: [old, future, incomplete], now });
    expect(rows[0].percent).toBe(100);
  });

  it("computes fatigue decayed by half-life", () => {
    const fatigue = fatigueOf({ sessions, exercises, now, bodyweightKg: 70 });
    expect(fatigue.chest).toBeGreaterThan(0);
    expect(fatigue.chest).toBeLessThanOrEqual(1);
    expect(fatigue.biceps).toBe(0);
    const later = fatigueOf({ sessions, exercises, now: now + 72 * 3600000, bodyweightKg: 70 });
    expect(later.chest).toBeLessThan(fatigue.chest);
    expect(fatigueOf({ sessions: null, now: Number.NaN })).toEqual(emptyMuscleMap(0));
  });

  it("accepts string dates, missing exercises, dateless sessions and tied session times in fatigue", () => {
    const fromString = fatigueOf({ sessions, exercises, now: new Date(now).toISOString(), bodyweightKg: 70 });
    expect(fromString).toEqual(fatigueOf({ sessions, exercises, now, bodyweightKg: 70 }));

    expect(fatigueOf({ sessions, now }).chest).toBe(0);
    expect(fatigueOf({ sessions: null, exercises, now }).chest).toBe(0);
    const dateless: SessionLike = { sets: [{ exercise_id: "1", reps: 8, weight: 80 }] };
    expect(fatigueOf({ sessions: [dateless, null as unknown as SessionLike], exercises, now }).chest).toBe(0);

    const tie = new Date(now - 3600000).toISOString();
    const tied = fatigueOf({
      sessions: [
        { startedAt: tie, completedAt: tie, sets: [{ exercise_id: "1", reps: 8, weight: 80 }] },
        { startedAt: tie, completedAt: tie, sets: [{ exercise_id: "2", reps: 10, weight: 0 }] },
      ],
      exercises,
      now,
      bodyweightKg: 70,
    });
    expect(tied.chest).toBeGreaterThan(0);
  });

  it("computes retained strength and trained-ness", () => {
    const meta = strengthMetaOf({ sessions, exercises, now });
    expect(meta.trained.chest).toBe(true);
    expect(meta.trained.biceps).toBe(false);
    expect(meta.values.chest).toBe(1);
    expect(meta.values.biceps).toBe(0.5);

    const later = strengthOf({ sessions, exercises, now: now + 30 * 86400000 });
    expect(later.chest).toBeLessThan(1);
    expect(later.chest).toBeGreaterThanOrEqual(0.5);
    expect(strengthMetaOf({ now: Number.NaN }).values.chest).toBe(0.5);
  });

  it("computes shared helpers", () => {
    expect(sessionStartMs({ startedAt: "2026-01-01T00:00:00Z" })).toBe(Date.parse("2026-01-01T00:00:00Z"));
    expect(sessionStartMs({ completedAt: "2026-01-01T00:00:00Z" })).toBe(Date.parse("2026-01-01T00:00:00Z"));
    expect(sessionStartMs({})).toBeNull();
    expect(epley1RM(100, 5)).toBeCloseTo(100 * (1 + 5 / 30), 5);
    expect(epley1RM(100, 20)).toBeCloseTo(140, 5);

    const byId = new Map<string | number, Exercise>([["1", bench], ["2", pushup]]);
    expect(loadKgFor(bench, { weight: 50, weight_unit: "lbs" }, null, 0)).toBeCloseTo(50 * 0.453592, 4);
    expect(loadKgFor(pushup, { weight: 0 }, { bodyweight: 70, bodyweightUnit: "kg" }, 0)).toBe(70);
    expect(loadKgFor(pushup, { weight: 10 }, { bodyweight: 154, bodyweightUnit: "lbs" }, 0)).toBeCloseTo(154 * 0.453592 + 10, 4);
    expect(loadKgFor(pushup, { weight: 0 }, {}, 80)).toBe(80);

    const oneRms = session1RMs(sessions[0], byId, 70);
    expect(oneRms.get("1")).toBeGreaterThan(80);
    expect(oneRms.get("2")).toBeGreaterThan(70);

    const tonnage = sessionTonnages(sessions[0], byId, 70);
    expect(tonnage.chest).toBeGreaterThan(0);
    expect(sessionTonnages(null, byId, 70).chest).toBe(0);
  });
});

describe("recoveryCompute edge cases", () => {
  const hoursAgo = (h: number) => new Date(now - h * 3600000).toISOString();
  const asSet = (s: Record<string, unknown>) => s as unknown as SetLike;

  it("parses string, camelCase and invalid set fields", () => {
    const session: SessionLike = {
      completedAt: hoursAgo(1),
      sets: [
        asSet({ exerciseId: "1", reps: "8", weight: null }),
        asSet({ exercise_id: "1", reps: "abc", weight: 70, weightUnit: "lbs" }),
        asSet({ exercise_id: "1", reps: 5, weight: "bad" }),
        asSet({ exercise_id: "1" }),
        asSet({ reps: 8, weight: 100 }),
      ],
    };
    const rows = computeRecovery({ exercises, allSessions: [session], now });
    expect(rows).toHaveLength(1);
    expect(rows[0].setCount).toBe(4);
    expect(rows[0].percent).toBeLessThan(100);
  });

  it("reports recovered and fatigued states and accepts string or Date now", () => {
    const light: SessionLike = {
      completedAt: hoursAgo(1),
      sets: [{ exercise_id: "1", reps: 1, weight: 1 }],
    };
    const heavy: SessionLike = {
      completedAt: hoursAgo(1),
      sets: [{ exercise_id: "1", reps: 100, weight: 1000 }],
    };
    const recovered = computeRecovery({ exercises, allSessions: [light], now: new Date(now) });
    expect(recovered[0].percent).toBe(100);
    expect(recovered[0].state).toBe("recovered");

    const fatigued = computeRecovery({ exercises, allSessions: [heavy], now: new Date(now).toISOString() });
    expect(fatigued[0].percent).toBe(0);
    expect(fatigued[0].state).toBe("fatigued");
  });

  it("handles missing collections, missing labels and sessions without sets", () => {
    expect(computeRecovery({ now })).toEqual([]);
    const noTarget = { id: "3", name: "X", category: null, target: null } as unknown as Exercise;
    const rows = computeRecovery({
      exercises: [noTarget],
      allSessions: [{ completedAt: hoursAgo(1), sets: undefined }],
      now,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].key).toBe("|||");
    expect(rows[0].label).toBe("");
    expect(rows[0].categoryLabel).toBe("");
    expect(rows[0].percent).toBe(100);
  });

  it("keeps the latest trained timestamp across sessions", () => {
    const newer = hoursAgo(2);
    const older = hoursAgo(10);
    const rows = computeRecovery({
      exercises,
      allSessions: [
        { completedAt: newer, sets: [{ exercise_id: "1", reps: 5, weight: 50 }] },
        { completedAt: older, sets: [{ exercise_id: "1", reps: 5, weight: 50 }] },
      ],
      now,
    });
    expect(rows[0].lastTrainedAt).toBe(newer);
    expect(rows[0].setCount).toBe(2);
  });

  it("normalizes loads for missing sets, units and bodyweight fallbacks", () => {
    expect(loadKgFor(bench, null, null, 0)).toBe(0);
    expect(loadKgFor(bench, asSet({ weight: "40", weightUnit: "lbs" }), null, 0)).toBeCloseTo(40 * 0.453592, 4);
    expect(loadKgFor(bench, asSet({ weight: Number.NaN }), null, 0)).toBe(0);
    expect(loadKgFor(bench, { weight: -10 }, null, 0)).toBe(0);
    expect(loadKgFor(pushup, { weight: 0 }, { bodyweight: 70 }, 0)).toBe(70);
    const lbSession = { bodyweight: 154, bodyweightUnit: "lb" } as unknown as SessionLike;
    expect(loadKgFor(pushup, { weight: 0 }, lbSession, 0)).toBeCloseTo(154 * 0.453592, 4);
    expect(loadKgFor(pushup, { weight: 0 }, {}, 0)).toBe(75);
  });

  it("uses one rep when epley reps are missing", () => {
    expect(epley1RM(50)).toBeCloseTo(50 * (1 + 1 / 30), 5);
  });

  it("skips invalid sets and keeps the best 1RM estimate", () => {
    const zero = { ...bench, id: "0" } as Exercise;
    const byId = new Map<string | number, Exercise>([
      ["0", zero],
      ["1", bench],
      ["2", pushup],
    ]);
    const session: SessionLike = {
      sets: [
        { exercise_id: "1", reps: 0, weight: 100 },
        { exercise_id: "1", weight: 100 },
        { exerciseId: "1", reps: 5, weight: 100 },
        { exercise_id: "1", reps: 3, weight: 100 },
        { exercise_id: "1", reps: 6, weight: 100 },
        { reps: 5, weight: 100 },
        { exercise_id: "0", reps: 5, weight: 0 },
      ],
    };
    const oneRms = session1RMs(session, byId, 0);
    expect(oneRms.get("1")).toBeCloseTo(100 * (1 + 6 / 30), 5);
    expect(oneRms.has("0")).toBe(false);
  });

  it("skips invalid tonnage sets and applies the fallback volume", () => {
    const zero = { ...bench, id: "0" } as Exercise;
    const byId = new Map<string | number, Exercise>([
      ["0", zero],
      ["1", bench],
      ["2", pushup],
    ]);
    const session: SessionLike = {
      sets: [
        asSet({ exercise_id: "1", weight: 100 }),
        { exercise_id: "1", reps: 0, weight: 100 },
        { reps: 6, weight: 100 },
        { exercise_id: "9", reps: 5, weight: 100 },
        { exerciseId: "1", reps: 5, weight: 50 },
        { exercise_id: "0", reps: 5, weight: 0 },
      ],
    };
    const tonnage = sessionTonnages(session, byId, 0);
    const fallback = (2000 / 3 / 10) * 1;
    expect(tonnage.chest).toBeGreaterThan(fallback);
  });
});
