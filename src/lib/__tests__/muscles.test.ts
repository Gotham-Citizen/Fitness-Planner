import { describe, expect, it } from "vitest";

import { alphaCompare, buildHierarchy, exerciseName, findExercise, localizedCategory, localizedEquipment, localizedMuscleGroup, localizedTarget, mediaUrl, movementInstructions, searchExercises, titleCase } from "../muscles";
import { approximateScore, normalizeForSearch } from "../search";

import type {  Exercise } from "../../types/index";

describe("muscles (part 1)", () => {
const ex = (overrides: Partial<Exercise> & { id: string | number; name: string }): Exercise => ({
  category: "chest",
  target: "pectorals",
  equipment: "barbell",
  ...overrides,
});

const exercises: Exercise[] = [
  ex({ id: 1, name: "Bench Press", nameZh: "卧推", nameEs: "Press banca", namePinyin: "wotui", nameInitials: "wt", difficulty: 2 }),
  ex({ id: 2, name: "Push Up", category: "chest", target: "pectorals", equipment: "body weight", difficulty: 1 }),
  ex({ id: 3, name: "Pull Up", category: "back", target: "lats", equipment: "body weight", difficulty: 3 }),
  ex({ id: 4, name: "Squat", category: "upper legs", target: "quads", equipment: "barbell", difficulty: 2 }),
  ex({ id: 5, name: "3/4 Sit-Up", category: "waist", target: "abs", equipment: "body weight" }),
];

describe("muscles", () => {
  it("title-cases labels and uses overrides", () => {
    expect(titleCase("upper arms")).toBe("Upper Arms");
    expect(titleCase("abs")).toBe("Abs");
    expect(titleCase("chest")).toBe("Chest");
  });

  it("localizes taxonomy labels", () => {
    expect(localizedCategory(null)).toBe("");
    expect(localizedCategory("chest")).toBe("Chest");
    expect(localizedTarget("pectorals")).toBe("Pectorals");
    expect(localizedEquipment(null)).toBeNull();
    expect(localizedEquipment("barbell")).toBe("barbell");
    expect(localizedMuscleGroup("chest")).toBe("Chest");
    expect(localizedMuscleGroup(null)).toBeNull();
  });

  it("picks exercise names by language", () => {
    expect(exerciseName(exercises[0], "en")).toBe("Bench Press");
    expect(exerciseName(exercises[0], "zh")).toBe("卧推");
    expect(exerciseName(exercises[0], "es")).toBe("Press banca");
    expect(exerciseName(null)).toBe("");
    const noZh = ex({ id: 9, name: "Curl" });
    expect(exerciseName(noZh, "zh")).toBe("Curl");
  });

  it("sorts digit names after letter names", () => {
    expect(alphaCompare({ name: "3/4 Sit-Up" }, { name: "Bench Press" })).toBeGreaterThan(0);
    expect(alphaCompare({ name: "Bench Press" }, { name: "3/4 Sit-Up" })).toBeLessThan(0);
    expect(alphaCompare({ name: "Alpha" }, { name: "Beta" })).toBeLessThan(0);
  });

  it("builds safe media URLs", () => {
    expect(mediaUrl(null)).toBe("");
    expect(mediaUrl("videos/1.gif")).toContain("videos/1.gif");
    expect(mediaUrl("https://example.com/a.gif")).toBe("https://example.com/a.gif");
    expect(mediaUrl("https://user:pass@example.com/a.gif")).toBe("");
    expect(mediaUrl("javascript:alert(1)")).toBe("");
    expect(mediaUrl("data:image/png;base64,abc")).toBe("");
  });

  it("resolves movement instructions with language fallback", () => {
    const withSteps: Exercise = ex({
      id: 1,
      name: "Bench",
      instruction_steps: { zh: ["第一步"], en: ["Step one"] },
      instructions: { zh: "中文说明", en: "English prose" },
    });
    expect(movementInstructions(withSteps, "zh")).toEqual({ steps: ["第一步"], prose: "中文说明" });
    expect(movementInstructions(withSteps, "es")).toEqual({ steps: ["Step one"], prose: "English prose" });
    expect(movementInstructions({ ...ex({ id: 2, name: "Curl" }), instructions: "  plain prose  " }, "en"))
      .toEqual({ steps: [], prose: "plain prose" });
    expect(movementInstructions(null, "en")).toEqual({ steps: [], prose: "" });
  });

  it("builds the category/target hierarchy in order", () => {
    const hierarchy = buildHierarchy(exercises, null, "en");
    expect(hierarchy[0].name).toBe("chest");
    expect(hierarchy[0].count).toBe(2);
    expect(hierarchy[0].targets[0].name).toBe("pectorals");
    expect(hierarchy[0].targets[0].exercises[0].name).toBe("Bench Press");
    expect(hierarchy.map((c) => c.name)).toEqual(["chest", "back", "waist", "upper legs"]);
  });

  it("sorts hierarchy exercises by difficulty when asked", () => {
    const hierarchy = buildHierarchy(exercises, "difficulty", "en");
    const chest = hierarchy.find((c) => c.name === "chest");
    expect(chest?.targets[0].exercises.map((e) => e.name)).toEqual(["Push Up", "Bench Press"]);
  });

  it("searches by name, localization and pinyin, with typo tolerance", () => {
    expect(searchExercises(exercises, "")).toEqual([]);
    expect(searchExercises(exercises, "bench")[0].name).toBe("Bench Press");
    expect(searchExercises(exercises, "卧推")[0].name).toBe("Bench Press");
    expect(searchExercises(exercises, "wt")[0].name).toBe("Bench Press");
    expect(searchExercises(exercises, "bnch")[0].name).toBe("Bench Press");
    expect(searchExercises(exercises, "chest").length).toBeGreaterThan(0);
  });

  it("finds exercises by id", () => {
    expect(findExercise(exercises, 1)?.name).toBe("Bench Press");
    expect(findExercise(exercises, 999)).toBeUndefined();
  });

  it("handles sparse exercise fields, ordering ties and search fallbacks", () => {
    const sparse = [
      { id: 101, name: "Zeta" },
      { id: 102, name: "Alpha", category: "custom", target: "custom-target", equipment: "machine", difficulty: undefined },
      { id: 103, name: "Beta", category: "custom", target: "custom-target", equipment: "machine", difficulty: 2 },
      { id: 104, name: "Gamma", category: "custom", target: "other-target", equipment: null, difficulty: 2 },
      { id: 105, name: "Squat", namePinyin: "shen dun", nameInitials: "sd" },
    ] as never;
    const byDifficulty = buildHierarchy(sparse, "difficulty", "en");
    expect(byDifficulty.length).toBeGreaterThan(0);
    expect(buildHierarchy(sparse, null, "en")[0].targets.length).toBeGreaterThan(0);
    expect(searchExercises(sparse, "custom", "zh").length).toBeGreaterThan(0);
    expect(searchExercises(sparse, "custom", "en").length).toBeGreaterThan(0);
    expect(searchExercises(sparse, "zzzz", "zh")).toEqual([]);
    expect(searchExercises(sparse, "shen", "en").length).toBeGreaterThan(0);
    expect(searchExercises(sparse, null as never)).toEqual([]);
    expect(searchExercises(null as never, "x")).toEqual([]);
  });
});
});

describe("muscles (part 2)", () => {
describe("lib coverage edges", () => {
it("covers muscle url catch, hierarchy ties and search ties", () => {
    expect(mediaUrl("https://[")).toBe("");
    expect(mediaUrl("javascript:alert(1)")).toBe("");
    const hierarchy = buildHierarchy(
      [
        { id: "1", name: "Zed", category: "custom", target: "zeta" },
        { id: "2", name: "Alpha", category: "custom", target: "alpha" },
        { id: "3", name: "Back", category: "back", target: "lats" },
        { id: "4", name: "Traps", category: "back", target: "traps" },
      ] as unknown as Exercise[],
      null,
    );
    expect(hierarchy.find((c) => c.name === "custom")?.targets.map((t) => t.name)).toEqual(["alpha", "zeta"]);
    expect(hierarchy.find((c) => c.name === "back")?.targets.map((t) => t.name)).toEqual(["lats", "traps"]);
    const results = searchExercises(
      [
        { id: "1", name: "Bench Press" },
        { id: "2", name: "Bench Press Alt" },
        { id: "3", name: "Bnch Press" },
      ] as unknown as Exercise[],
      "bench",
    );
    expect(results).toHaveLength(3);
    expect(approximateScore("press", "  ")).toBeNull();
    expect(normalizeForSearch("Café")).toBe("cafe");
  });
  });
});
