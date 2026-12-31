import { describe, expect, it } from "vitest";

import { computePersonalRecords } from "../personalRecords";

import type { Exercise, SessionLike } from "../../types/index"

const sessions = (value: unknown): SessionLike[] => value as SessionLike[];

const sessions_14: SessionLike[] = [
  {
    id: "s1",
    completedAt: "2026-01-01T10:00:00Z",
    sets: [
      { exercise_id: "0025", reps: 10, weight: 50, weight_unit: "kg" },
      { exercise_id: "ex_25", reps: 0, weight: 50, weight_unit: "kg" },
    ],
  },
  {
    id: "s2",
    completedAt: "2026-01-05T10:00:00Z",
    sets: [
      { exercise_id: "25", reps: 1, weight: 80, weight_unit: "kg" },
      { exercise_id: "7", reps: 5, weight: 100, weight_unit: "lbs" },
    ],
  },
];

const exercises = [
  { id: "0025", name: "Bench Press" },
  { id: "7", title: "Squat" },
] as unknown as Exercise[];

const recordsMax = (rows: { best1RMKg: number }[]): number => Math.max(...rows.map((r) => r.best1RMKg));

describe("personalRecords part 1", () => {
  describe("personalRecords invalid input guards", () => {
it("skips bad weights, missing ids, missing sets and reads camelCase fields", () => {
    const sessions = [
      {
        id: "s1",
        completedAt: "2026-01-01T10:00:00Z",
        sets: [
          { exercise_id: "e1", weight: 70, weight_unit: "kg", reps: 5 },
          { exercise_id: "e1", weight: 0, weight_unit: "kg", reps: 5 },
          { exercise_id: "e1", weight: 60, weightUnit: "lbs", reps: 5 },
          { exercise_id: "e1", weight: 50, weightUnit: "lbs" },
          { weight: 70, weight_unit: "kg", reps: 5 },
        ],
      },
      { id: "s2", completedAt: "2026-01-02T10:00:00Z", sets: null },
    ] as unknown as SessionLike[];
    const records = computePersonalRecords(sessions, {
      limit: 0,
      exercises: [{ id: "e1", name: "Bench" }, { name: "No id" }, null] as unknown as Exercise[],
    });
    expect(records).toHaveLength(1);
    expect(records[0].maxWeightKg).toBe(70);
    expect(records[0].setCount).toBe(2);
  });
  });
});

describe("personalRecords part 2", () => {
  describe("lib coverage edges", () => {
it("handles personal record name and id fallbacks", () => {
    const rows = computePersonalRecords(
      sessions([
        {
          id: "s1",
          completedAt: "2026-01-01T10:00:00Z",
          sets: [
            { exercise_id: 25, weight: 10, weight_unit: "kg", reps: 5 },
            { exercise_id: "25", weight: "20", weight_unit: "kg", reps: 1 },
            { exercise_id: "25", weight: 15, weight_unit: "kg", reps: 0 },
          ],
        },
        { id: "s2", completedAt: "2026-01-02T10:00:00Z", sets: undefined },
        {
          id: "s3",
          sets: [{ exerciseId: "abc", weight: 5, weight_unit: "lbs", reps: 3 }],
        },
      ]),
      { limit: 0, exercises: [{ id: 25 } as unknown as Exercise] },
    );
    expect(rows.map((row) => row.name)).toContain("Exercise #25");
    expect(rows.find((row) => row.exerciseId === "25")?.maxWeightKg).toBe(20);
  });
  });
});

describe("personalRecords part 3", () => {
  describe("personalRecords", () => {
  it("computes records per normalized exercise id", () => {
    const records = computePersonalRecords(sessions_14, { limit: 0, exercises });
    expect(records).toHaveLength(2);

    const bench = records.find((r) => r.name === "Bench Press");
    expect(bench).toBeDefined();
    expect(bench?.maxWeightKg).toBe(80);
    expect(bench?.maxWeightDate).toBe("2026-01-05T10:00:00Z");
    expect(bench?.setCount).toBe(2);
    expect(bench?.meta?.id).toBe("0025");
    expect(bench?.lastDate).toBe("2026-01-05T10:00:00Z");
  });

  it("handles lb weights and name aliases", () => {
    const records = computePersonalRecords(sessions_14, { limit: 0, exercises });
    const squat = records.find((r) => r.name === "Squat");
    expect(squat?.maxWeightKg).toBeCloseTo(100 * 0.453592, 3);
  });

  it("falls back to Exercise #id when no metadata matches", () => {
    const records = computePersonalRecords(sessions_14, { limit: 0 });
    expect(records.some((r) => r.name.startsWith("Exercise #"))).toBe(true);
  });

  it("sorts by estimated 1RM and applies the limit", () => {
    const top = computePersonalRecords(sessions_14, { limit: 1, exercises });
    expect(top).toHaveLength(1);
    expect(top[0].best1RMKg).toBeGreaterThanOrEqual(recordsMax(top));
    const all = computePersonalRecords(sessions_14, { limit: 0, exercises });
    expect(top[0].best1RMKg).toBe(all[0].best1RMKg);
  });

  it("returns an empty list for missing sessions", () => {
    expect(computePersonalRecords(null)).toEqual([]);
    expect(computePersonalRecords([{ sets: [] }], { limit: 0 })).toEqual([]);
  });
});
});
