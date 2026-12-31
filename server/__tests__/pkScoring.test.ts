// Regression tests for the PK duration tie-break: only whole seconds count.
import { describe, expect, it } from "vitest";

import { scorePkMatch } from "../pkScoring";

const exercises = [
  { id: "bench", name: "Barbell Bench Press", category: "chest", equipment: "barbell" },
];

const participants = [
  { user_id: "u1", gender: "female" },
  { user_id: "u2", gender: "female" },
];

// Identical work gives identical points and volume. Durations below 10 minutes
// share the same 1.25 time factor, so only the tie-break can separate them.
const session = (start: string, end: string, sets = [{ exercise_id: "bench", reps: 5, weight: 60, weight_unit: "kg" }]) => ({
  startedAt: start,
  completedAt: end,
  sets,
});

const match = (u1End: string, u2End: string) =>
  scorePkMatch({
    participants,
    exercises,
    sessions: {
      u1: session("2026-01-01T10:00:00.000Z", u1End),
      u2: session("2026-01-01T10:00:00.000Z", u2End),
    },
  });

describe("scorePkMatch duration tie-break", () => {
  it("ignores millisecond differences within the same second when scores and volume tie", () => {
    // 25.442 s vs 25.236 s: the result screen shows 25 s for both.
    const result = match("2026-01-01T10:00:25.442Z", "2026-01-01T10:00:25.236Z");

    expect(result.scores.u1).toBe(result.scores.u2);
    expect(result.breakdown.u1.durationMs).toBe(25442);
    expect(result.breakdown.u2.durationMs).toBe(25236);
    expect(result.breakdown.u1.totalVolumeKg).toBe(result.breakdown.u2.totalVolumeKg);

    expect(result.tieBreak).toBe("draw");
    expect(result.winnerId).toBeNull();
  });

  it("lets duration decide when the displayed whole seconds differ", () => {
    // 25 s vs 26 s: the shorter session wins.
    const result = match("2026-01-01T10:00:25.442Z", "2026-01-01T10:00:26.236Z");

    expect(result.scores.u1).toBe(result.scores.u2);
    expect(result.tieBreak).toBe("duration");
    expect(result.winnerId).toBe("u1");

    // Swapping the sides swaps the winner.
    const reversed = match("2026-01-01T10:00:26.236Z", "2026-01-01T10:00:25.442Z");
    expect(reversed.scores.u1).toBe(reversed.scores.u2);
    expect(reversed.tieBreak).toBe("duration");
    expect(reversed.winnerId).toBe("u2");
  });

  it("falls through to volume when scores and whole-second durations tie", () => {
    // 10 kg x 10 gives total 18 with 100 kg volume; 15 kg x 3 gives total 18
    // with 45 kg volume. Both sessions last 25 whole seconds (durations differ
    // by milliseconds only), so the higher volume must decide.
    const result = scorePkMatch({
      participants,
      exercises,
      sessions: {
        u1: session("2026-01-01T10:00:00.000Z", "2026-01-01T10:00:25.442Z", [
          { exercise_id: "bench", reps: 10, weight: 10, weight_unit: "kg" },
        ]),
        u2: session("2026-01-01T10:00:00.000Z", "2026-01-01T10:00:25.236Z", [
          { exercise_id: "bench", reps: 3, weight: 15, weight_unit: "kg" },
        ]),
      },
    });

    expect(result.scores.u1).toBe(18);
    expect(result.scores.u2).toBe(18);
    expect(result.breakdown.u1.durationMs).toBe(25442);
    expect(result.breakdown.u2.durationMs).toBe(25236);
    expect(result.breakdown.u1.totalVolumeKg).toBe(100);
    expect(result.breakdown.u2.totalVolumeKg).toBe(45);
    expect(result.tieBreak).toBe("volume");
    expect(result.winnerId).toBe("u1");

    // Swapping the sides still picks the side with the higher volume.
    const swapped = scorePkMatch({
      participants,
      exercises,
      sessions: {
        u1: session("2026-01-01T10:00:00.000Z", "2026-01-01T10:00:25.236Z", [
          { exercise_id: "bench", reps: 3, weight: 15, weight_unit: "kg" },
        ]),
        u2: session("2026-01-01T10:00:00.000Z", "2026-01-01T10:00:25.442Z", [
          { exercise_id: "bench", reps: 10, weight: 10, weight_unit: "kg" },
        ]),
      },
    });
    expect(swapped.scores.u1).toBe(18);
    expect(swapped.scores.u2).toBe(18);
    expect(swapped.tieBreak).toBe("volume");
    expect(swapped.winnerId).toBe("u2");
  });
});

describe("scorePkMatch core scoring", () => {
  it("scores sets with the documented formula and picks the higher total", () => {
    // Male bench: benchmark thresholds[4] = 96 kg. Both sessions last 60 min,
    // so timeFactor = clamp(60 / 60, 0.8, 1.25) = 1.
    // u1: 100 kg x 5 -> e1RM 116.67 kg (116.67 / 96 <= 1.5), volume 500 kg.
    //   points = 40 * 116.67 / 96 + 2 * 500 / 96 = 48.61 + 10.42 = 59.03 -> 59.
    // u2: 50 kg x 5 -> e1RM 58.33 kg, volume 250 kg.
    //   points = 40 * 58.33 / 96 + 2 * 250 / 96 = 24.31 + 5.21 = 29.51 -> 30.
    const result = scorePkMatch({
      participants: [
        { user_id: "u1", gender: "male" },
        { user_id: "u2", gender: "male" },
      ],
      exercises,
      sessions: {
        u1: session("2026-01-01T10:00:00.000Z", "2026-01-01T11:00:00.000Z", [
          { exercise_id: "bench", reps: 5, weight: 100, weight_unit: "kg" },
        ]),
        u2: session("2026-01-01T10:00:00.000Z", "2026-01-01T11:00:00.000Z", [
          { exercise_id: "bench", reps: 5, weight: 50, weight_unit: "kg" },
        ]),
      },
    });

    expect(result.scores).toEqual({ u1: 59, u2: 30 });
    expect(result.tieBreak).toBe("score");
    expect(result.winnerId).toBe("u1");
    expect(result.breakdown.u1).toMatchObject({
      total: 59,
      durationMs: 3_600_000,
      timeFactor: 1,
      totalVolumeKg: 500,
      exercises: [{
        exerciseId: "bench",
        name: "Barbell Bench Press",
        tableKey: "bench",
        benchmarkKg: 96,
        estimated1RmKg: 116.67,
        volumeKg: 500,
        points: 59.03,
      }],
    });
  });

  const oneLifter = (
    participant: Record<string, unknown>,
    sets: { exercise_id: string; reps: number; weight: number; weight_unit: string }[],
  ) => scorePkMatch({
    participants: [{ user_id: "u1", ...participant }],
    exercises,
    sessions: {
      u1: session("2026-01-01T10:00:00.000Z", "2026-01-01T11:00:00.000Z", sets),
    },
  });

  it("caps the Epley estimate at 12 reps", () => {
    // Female bench benchmark 51 kg. 40 kg x 20 reps uses 12 reps in Epley:
    // e1RM = 40 * (1 + 12 / 30) = 56 kg, not 40 * (1 + 20 / 30).
    const result = oneLifter({ gender: "female" }, [
      { exercise_id: "bench", reps: 20, weight: 40, weight_unit: "kg" },
    ]);

    const lift = result.breakdown.u1.exercises[0];
    expect(lift.estimated1RmKg).toBe(56);
    // points = 40 * 56 / 51 + 2 * 800 / 51 = 43.92 + 31.37 = 75.29.
    expect(lift.volumeKg).toBe(800);
    expect(lift.points).toBe(75.29);
    expect(result.scores.u1).toBe(75);
  });

  it("clamps the estimated 1RM ratio at 1.5 of the benchmark", () => {
    // Female bench benchmark 51 kg, elite cap 97 kg. 200 kg x 1 caps e1RM at
    // 97 kg; 97 / 51 is 1.9, so the ratio clamp holds the strength term at 60.
    const result = oneLifter({ gender: "female" }, [
      { exercise_id: "bench", reps: 1, weight: 200, weight_unit: "kg" },
    ]);

    const lift = result.breakdown.u1.exercises[0];
    expect(lift.estimated1RmKg).toBe(97);
    // points = 40 * 1.5 + 2 * 200 / 51 = 60 + 7.84 = 67.84.
    expect(lift.points).toBe(67.84);
    expect(result.scores.u1).toBe(68);
  });

  it("falls back to user_gender and treats non-male genders as female", () => {
    const sets = [{ exercise_id: "bench", reps: 5, weight: 40, weight_unit: "kg" }];

    // Missing snapshot gender: the account's user_gender picks the female table.
    const fallback = oneLifter({ gender: null, user_gender: "female" }, sets);
    // Unknown gender also maps to the female table.
    const other = oneLifter({ gender: "other" }, sets);

    for (const result of [fallback, other]) {
      const lift = result.breakdown.u1.exercises[0];
      expect(lift.benchmarkKg).toBe(51);
      expect(lift.estimated1RmKg).toBe(46.67);
      expect(lift.points).toBe(44.44);
      expect(result.scores.u1).toBe(44);
    }
  });

  it("converts pounds to kilograms before scoring", () => {
    // Male bench benchmark 96 kg. 100 lbs x 5 -> 45.359237 kg:
    // e1RM = 52.919110 kg, volume = 226.796185 kg.
    // points = 40 * 52.919110 / 96 + 2 * 226.796185 / 96 = 22.05 + 4.72 = 26.77.
    const result = oneLifter({ gender: "male" }, [
      { exercise_id: "bench", reps: 5, weight: 100, weight_unit: "lbs" },
    ]);

    const lift = result.breakdown.u1.exercises[0];
    expect(lift.estimated1RmKg).toBe(52.92);
    expect(lift.volumeKg).toBe(226.8);
    expect(lift.points).toBe(26.77);
    expect(result.scores.u1).toBe(27);
  });

  it("skips sets without an exercise id and reads camelCase aliases", () => {
    const result = scorePkMatch({
      participants: [
        { userId: "u1", gender: "male" },
        { userId: "u2", gender: "male" },
      ],
      exercises,
      sessions: {
        // Aliases on both the session and the set; the null id is skipped.
        u1: {
          started_at: "2026-01-01T10:00:00.000Z",
          completed_at: "2026-01-01T11:00:00.000Z",
          sets: [
            { exercise_id: null, reps: 5, weight: 100 },
            { exerciseId: "bench", reps: 5, weight: 50, weightUnit: "kg" },
          ],
        },
        u2: session("2026-01-01T10:00:00.000Z", "2026-01-01T11:00:00.000Z", [
          { exercise_id: "bench", reps: 5, weight: 100, weight_unit: "kg" },
        ]),
      },
    });

    expect(result.breakdown.u1.exercises).toHaveLength(1);
    expect(result.breakdown.u1).toMatchObject({
      durationMs: 3_600_000,
      totalVolumeKg: 250,
    });
    expect(result.scores).toEqual({ u1: 30, u2: 59 });
    expect(result.tieBreak).toBe("score");
    // The second participant has the higher score.
    expect(result.winnerId).toBe("u2");
  });

  it("scores an unknown exercise with the fallback table and a null name", () => {
    // No catalog row: the table matcher falls back to barbell curl (45 kg).
    // 10 kg x 10 -> e1RM 13.33 kg, volume 100 kg.
    // points = 40 * 13.33 / 45 + 2 * 100 / 45 = 11.85 + 4.44 = 16.30.
    const result = scorePkMatch({
      participants: [{ user_id: "u1", gender: "male" }],
      exercises: [],
      sessions: {
        u1: session("2026-01-01T10:00:00.000Z", "2026-01-01T11:00:00.000Z", [
          { exercise_id: "ghost", reps: 10, weight: 10, weight_unit: "kg" },
        ]),
      },
    });

    expect(result.breakdown.u1.exercises[0]).toMatchObject({
      exerciseId: "ghost",
      name: null,
      tableKey: "barbell_curl",
      benchmarkKg: 45,
      estimated1RmKg: 13.33,
      volumeKg: 100,
      points: 16.3,
    });
    expect(result.scores.u1).toBe(16);
  });

  it("treats invalid reps and weights as zero", () => {
    // "abc" reps count as 0 reps, so the set keeps only its strength term.
    // Non-positive or unreadable weights add no 1RM and no volume.
    const result = scorePkMatch({
      participants: [{ user_id: "u1", gender: "male" }],
      exercises,
      sessions: {
        u1: {
          startedAt: "2026-01-01T10:00:00.000Z",
          completedAt: "2026-01-01T11:00:00.000Z",
          sets: [
            { exercise_id: "bench", reps: "abc", weight: 100, weight_unit: "kg" },
            { exercise_id: "bench", reps: 5, weight: "heavy", weight_unit: "kg" },
            { exercise_id: "bench", reps: -2, weight: -50, weight_unit: "kg" },
          ],
        },
      },
    });

    const lift = result.breakdown.u1.exercises[0];
    expect(lift.estimated1RmKg).toBe(100);
    expect(lift.volumeKg).toBe(0);
    // points = 40 * 100 / 96 = 41.67.
    expect(lift.points).toBe(41.67);
    expect(result.scores.u1).toBe(42);
  });

  it("uses the male table for a missing gender and scores an empty session as zero", () => {
    const result = scorePkMatch({
      participants: [{ user_id: "u1" }, { user_id: "u2" }],
      exercises,
      sessions: {
        u1: session("2026-01-01T10:00:00.000Z", "2026-01-01T11:00:00.000Z", [
          { exercise_id: "bench", reps: 5, weight: 40, weight_unit: "kg" },
        ]),
        // u2 has no session at all: an empty side must still land in the breakdown.
      },
    });

    // Both gender fields are absent, so the male bench benchmark applies.
    expect(result.breakdown.u1.exercises[0].benchmarkKg).toBe(96);
    expect(result.breakdown.u2).toMatchObject({
      total: 0,
      durationMs: 0,
      totalVolumeKg: 0,
      exercises: [],
    });
    expect(result.scores).toEqual({ u1: 24, u2: 0 });
    expect(result.winnerId).toBe("u1");
  });
});
