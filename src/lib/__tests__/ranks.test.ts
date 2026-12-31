import { describe, expect, it } from "vitest";

import { isMaleGender, matchTableForExercise, previousBestsByExercise, rankForWeight, RANKS,rankUpForSession, weightToKg } from "../ranks";
import { formatLastTrained } from "../recoveryMetrics";
import { strengthMetaOf } from "../strength";

import type { Exercise, SessionLike } from "../../types/index"

const badWeight = "bad" as unknown as number;

const bench = { name: "Bench Press", equipment: "barbell" };

const exercises = [{ id: "1", name: "Bench Press" }] as unknown as Exercise[];

describe("ranks part 1", () => {
  describe("baseline restore: pure helpers", () => {
it("handles missing rank weights, default language and invalid sessions", () => {
    expect(weightToKg(null)).toBeNull();
    expect(formatLastTrained(null)).toBe("not trained yet");
    expect(formatLastTrained("not-a-date", "zh")).toBe("刚刚");

    const bench = { id: "1", name: "Bench", target: "chest", category: "chest", equipment: "barbell" } as Exercise;
    const now = Date.UTC(2026, 0, 14, 12);
    const recent = new Date(now - 3600000).toISOString();
    const meta = strengthMetaOf({
      exercises: [bench],
      now,
      sessions: [
        { id: "bad-date", completedAt: "not-a-date", sets: [{ exercise_id: "1", reps: 5 }] },
        {
          id: "mixed",
          completedAt: recent,
          sets: [{ reps: 5 }, { exercise_id: "1", reps: 5 }],
        },
      ] as never,
    });
    expect(meta.trained.chest).toBe(true);
  });
  });
});

describe("ranks part 2", () => {
  describe("ranks fallback branches", () => {
const bench = { id: "1", name: "Bench Press" } as Exercise;

const squat = { id: "2", name: "Back Squat" } as Exercise;

it("covers unit defaults, sled names and category fallbacks", () => {
    expect(weightToKg(70)).toBe(70);
    expect(matchTableForExercise({ name: "Sled Press" }).key).toBe("leg_press");
    expect(matchTableForExercise({ name: "Lunge", category: "lower legs" }).key).toBe("squat");
    expect(matchTableForExercise({ name: "Lunge", category: "upper legs" }).key).toBe("squat");
    expect(matchTableForExercise({ name: "Fly", category: "shoulders" }).key).toBe("ohp");
  });

it("covers invalid sets, same-tier gains, female tables and multiple exercises", () => {
    expect(
      rankUpForSession(
        {
          id: "cur",
          sets: [
            { exercise_id: "1", weight: badWeight, weight_unit: "kg" },
            { exercise_id: "1", weight: 0, weight_unit: "kg" },
          ],
        },
        null,
        [bench],
      ),
    ).toBeNull();

    const sameTier = rankUpForSession(
      { id: "cur", sets: [{ exercise_id: "1", weight: 55, weight_unit: "kg" }] },
      [{ id: "old", sets: [{ exercise_id: "1", weight: 50, weight_unit: "kg" }] }],
      [bench],
      "male",
    );
    expect(sameTier).toBeNull();

    const female = rankUpForSession(
      { id: "cur", sets: [{ exercise_id: "1", weight: 30, weight_unit: "kg" }] },
      [{ id: "old", sets: [{ exercise_id: "1", weight: 20, weight_unit: "kg" }] }],
      [bench],
      "female",
    );
    expect(female?.from).toBe("Bronze");
    expect(female?.to).toBe("Silver");

    const multiple = rankUpForSession(
      {
        id: "cur",
        sets: [
          { exercise_id: "1", weight: 90, weight_unit: "kg" },
          { exercise_id: "1", weight: 85, weight_unit: "kg" },
          { exercise_id: "2", weight: 100, weight_unit: "kg" },
        ],
      },
      [
        {
          id: "old",
          sets: [
            { exercise_id: "1", weight: 50, weight_unit: "kg" },
            { exercise_id: "1", weight: 40, weight_unit: "kg" },
            { exercise_id: "2", weight: 70, weight_unit: "kg" },
            { exercise_id: "2", weight: 60, weight_unit: "kg" },
          ],
        },
        { id: "no-sets" },
        {
          id: "bad",
          sets: [
            { weight: 50, weight_unit: "kg" },
            { exercise_id: "x", weight: 0, weight_unit: "kg" },
            { exercise_id: "x", weight: badWeight, weight_unit: "kg" },
          ],
        },
      ],
      [bench, squat],
      "male",
    );
    expect(multiple).toMatchObject({ exerciseId: "1", step: 3 });
  });
  });
});

describe("ranks part 3", () => {
  describe("ranks", () => {
  it("detects male gender and converts weight to kg", () => {
    expect(isMaleGender("male")).toBe(true);
    expect(isMaleGender(" MALE ")).toBe(true);
    expect(isMaleGender("female")).toBe(false);
    expect(isMaleGender("other")).toBe(false);
    expect(isMaleGender(null)).toBe(true);
    expect(weightToKg(100, "kg")).toBe(100);
    expect(weightToKg(100)).toBe(100);
    expect(weightToKg(100, "lbs")).toBeCloseTo(45.3592, 4);
    expect(weightToKg("100", "lbs")).toBeCloseTo(45.3592, 4);
    expect(weightToKg("bad", "kg")).toBeNull();
    expect(weightToKg(null)).toBeNull();
    expect(weightToKg(undefined, "kg")).toBeNull();
    expect(weightToKg(-5, "kg")).toBe(-5);
  });

  it("matches exercises to rank tables", () => {
    expect(matchTableForExercise(bench).key).toBe("bench");
    expect(matchTableForExercise(bench, "female").thresholds[0]).toBe(19);
    expect(matchTableForExercise(bench, null).key).toBe("bench");
    expect(matchTableForExercise({ name: "Back Squat" }).key).toBe("squat");
    expect(matchTableForExercise({ name: "Deadlift" }).key).toBe("deadlift");
    expect(matchTableForExercise({ name: "Overhead Press" }).key).toBe("ohp");
    expect(matchTableForExercise({ name: "Bent-Over Row" }).key).toBe("row");
    expect(matchTableForExercise({ name: "Hip Thrust" }).key).toBe("hip_thrust");
    expect(matchTableForExercise({ name: "Glute Bridge" }).key).toBe("hip_thrust");
    expect(matchTableForExercise({ name: "Leg Press" }).key).toBe("leg_press");
    expect(matchTableForExercise({ name: "Sled Press" }).key).toBe("leg_press");
    expect(matchTableForExercise({ name: "Sled" }).key).toBe("barbell_curl");
    expect(matchTableForExercise({ name: "Shoulder Press" }).key).toBe("ohp");
    expect(matchTableForExercise({ name: "Military Press" }).key).toBe("ohp");
    expect(matchTableForExercise({ name: "OHP" }).key).toBe("ohp");
    expect(matchTableForExercise({ name: "Dumbbell Curl" }).key).toBe("db_curl");
    expect(matchTableForExercise({ name: "Barbell Curl" }).key).toBe("barbell_curl");
    expect(matchTableForExercise({ name: "Curl" }).key).toBe("barbell_curl");
    expect(matchTableForExercise({ name: "Curl", equipment: "dumbbell" }).key).toBe("db_curl");
    expect(matchTableForExercise({ name: "Anything", category: "chest" }).key).toBe("bench");
    expect(matchTableForExercise({ name: "Anything", category: "back" }).key).toBe("row");
    expect(matchTableForExercise({ name: "Anything", category: "upper legs" }).key).toBe("squat");
    expect(matchTableForExercise({ name: "Anything", category: "lower legs" }).key).toBe("squat");
    expect(matchTableForExercise({ name: "Anything", category: "shoulders" }).key).toBe("ohp");
    expect(matchTableForExercise({ name: "Anything" }).key).toBe("barbell_curl");
    expect(matchTableForExercise(null).key).toBe("barbell_curl");
    expect(matchTableForExercise(undefined, "female").key).toBe("barbell_curl");
  });

  it("ranks weights into tiers and computes progress", () => {
    const unranked = rankForWeight(0, bench, "male");
    expect(unranked.tier).toBe("Unranked");
    expect(unranked.tierIndex).toBe(-1);
    expect(rankForWeight(null, bench, "male").tier).toBe("Unranked");
    expect(rankForWeight(-10, bench, "male").tier).toBe("Unranked");
    expect(rankForWeight(Number.NaN, bench, "male").tier).toBe("Unranked");
    expect(rankForWeight(0, bench, "female").gender).toBe("female");

    const iron = rankForWeight(40, bench, "male");
    expect(iron.tier).toBe(RANKS[0]);
    expect(iron.nextAt).toBe(49);
    expect(iron.progress).toBeGreaterThan(0);

    const nearIron = rankForWeight(48.9, bench, "male");
    expect(nearIron.tier).toBe("Iron");
    expect(nearIron.progress).toBeCloseTo(48.9 / 49, 4);

    const bronze = rankForWeight(49, bench, "male");
    expect(bronze.tier).toBe("Bronze");
    expect(bronze.min).toBe(49);
    expect(bronze.nextAt).toBe(60);
    expect(bronze.progress).toBe(0);

    const platinum = rankForWeight(85, bench, "male");
    expect(platinum.tier).toBe("Platinum");
    expect(platinum.min).toBe(83);
    expect(platinum.nextAt).toBe(96);

    const top = rankForWeight(500, bench, "male");
    expect(top.tier).toBe("Challenger");
    expect(top.nextAt).toBeNull();
    expect(top.progress).toBe(1);

    expect(rankForWeight(85, bench, "male").progress).toBeLessThanOrEqual(1);
    expect(rankForWeight(85, bench, "female").tier).toBe("Grandmaster");
    expect(rankForWeight(85, bench, "female").gender).toBe("female");
    expect(rankForWeight(85, bench, null).gender).toBe("male");
    expect(rankForWeight(85, bench).gender).toBe("male");
  });

  it("finds previous bests per exercise, optionally excluding a session", () => {
    const sessions: (SessionLike & { id?: string })[] = [
      { id: "s1", sets: [{ exercise_id: "1", weight: 60, weight_unit: "kg" }] },
      { id: "s2", sets: [{ exercise_id: "1", weight: 80, weight_unit: "kg" }] },
    ];
    expect(previousBestsByExercise(sessions).get("1")).toBe(80);
    expect(previousBestsByExercise(sessions, "s2").get("1")).toBe(60);
    expect(previousBestsByExercise(null).size).toBe(0);
  });

  it("handles sparse session data in previous bests", () => {
    const sessions = [
      null,
      { id: "skip", sets: [{ exercise_id: "1", weight: 100, weight_unit: "kg" }] },
      {
        id: "keep",
        sets: [
          null,
          { exercise_id: "", weight: 100, weight_unit: "kg" },
          { exercise_id: "1", weight: 0, weight_unit: "kg" },
          { exercise_id: "1", weight: 40, weight_unit: "kg" },
          { exercise_id: "1", weight: 30, weight_unit: "kg" },
          { exercise_id: "1", weight: 50, weight_unit: "lbs" },
        ],
      },
    ] as unknown as (SessionLike & { id?: string })[];
    expect(previousBestsByExercise(sessions, "skip").get("1")).toBe(40);
    expect(previousBestsByExercise(sessions, null).get("1")).toBe(100);
    expect(previousBestsByExercise([{ id: "nosets" }], null).size).toBe(0);
  });

  it("finds the best rank-up in a session", () => {
    const previous: SessionLike[] = [
      { id: "old", completedAt: "2026-01-01T10:00:00Z", sets: [{ exercise_id: "1", weight: 45, weight_unit: "kg" }] },
    ];
    const current: SessionLike & { id?: string } = {
      id: "new",
      completedAt: "2026-01-05T10:00:00Z",
      sets: [{ exercise_id: "1", weight: 85, weight_unit: "kg" }],
    };
    const up = rankUpForSession(current, previous, exercises, "male");
    expect(up).toMatchObject({ exerciseId: "1", from: "Iron", to: "Platinum", step: 4 });
    expect(rankUpForSession(current, [], exercises, "male")).toBeNull();
    expect(rankUpForSession(null, previous, exercises, "male")).toBeNull();
    expect(rankUpForSession(null, null)).toBeNull();
  });

  it("handles rank-up edge cases", () => {
    const previous: SessionLike[] = [
      {
        id: "old",
        sets: [
          { exercise_id: "1", weight: 45, weight_unit: "kg" },
          { exercise_id: "2", weight: 60, weight_unit: "kg" },
          { exercise_id: "3", weight: 50, weight_unit: "kg" },
          { exercise_id: "5", weight: 45, weight_unit: "kg" },
          { exercise_id: "6", weight: 45, weight_unit: "kg" },
        ],
      },
    ];
    const current: SessionLike & { id?: string } = {
      id: "new",
      sets: [
        { exercise_id: "", weight: 100, weight_unit: "kg" },
        { exercise_id: "1", weight: "bad" as unknown as number, weight_unit: "kg" },
        { exercise_id: "1", weight: 0, weight_unit: "kg" },
        { exercise_id: "1", weight: 50, weight_unit: "kg" },
        { exercise_id: "1", weight: 85, weight_unit: "kg" },
        { exercise_id: "1", weight: 70, weight_unit: "kg" },
        { exercise_id: "2", weight: 59, weight_unit: "kg" },
        { exercise_id: "3", weight: 100, weight_unit: "kg" },
        { exercise_id: "4", weight: 100, weight_unit: "kg" },
        { exercise_id: "5", weight: 85, weight_unit: "kg" },
        { exercise_id: "6", weight: 46, weight_unit: "kg" },
      ],
    };
    const list = [
      { id: "1", name: "Bench Press" },
      { id: "2", name: "Bench Press" },
      { id: "3", name: "Squat" },
      { id: "4", name: "Unknown" },
    ] as unknown as Exercise[];
    const up = rankUpForSession(current, previous, list, "male");
    expect(up).toMatchObject({ exerciseId: "1", from: "Iron", to: "Platinum", step: 4 });

    const noSets: SessionLike & { id?: string } = { id: "empty" };
    expect(rankUpForSession(noSets, previous, list, "male")).toBeNull();
    expect(rankUpForSession(current, previous, list, "female")).not.toBeNull();
  });
});
});
