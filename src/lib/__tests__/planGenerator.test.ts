import { describe, expect, it } from "vitest";

import { generatePlan } from "../planGenerator";
import { PRESETS } from "../presets/index";

import type {  Exercise } from "../../types/index";

describe("planGenerator (part 1)", () => {
// Resolve every preset slot to a synthetic catalog row so plans are non-empty.
const names = [...new Set(PRESETS.flatMap((p) => p.slots.map((s) => s.exercise)))];

const exercises = names.map((name, index) => ({ id: String(index + 1), name })) as Exercise[];

describe("planGenerator", () => {
  it("builds a weekly plan for each goal and equipment", () => {
    for (const goal of ["strength", "build", "slim", "endurance"]) {
      for (const equipment of ["gym", "dumbbell", "bodyweight", "band"]) {
        const plan = generatePlan({ goal, equipment, daysPerWeek: 3, experience: "beginner", sessionMinutes: 60 }, exercises);
        expect(plan.lists.length).toBeGreaterThan(0);
        expect(plan.lists.length).toBe(plan.weekdays.length);
        expect(plan.lists.length).toBeLessThanOrEqual(6);
      }
    }
  });

  it("clamps the day count between 1 and 6", () => {
    expect(generatePlan({ goal: "build", equipment: "gym", daysPerWeek: 0 }, exercises).lists.length).toBe(3);
    expect(generatePlan({ goal: "build", equipment: "gym", daysPerWeek: 99 }, exercises).lists.length).toBe(6);
    expect(generatePlan({ goal: "build", equipment: "gym" }, exercises).lists.length).toBe(3);
  });

  it("uses localized day prefixes", () => {
    const zh = generatePlan({ goal: "build", equipment: "gym", daysPerWeek: 2 }, exercises, "zh");
    expect(zh.lists[0].name.startsWith("第 1 天 · ")).toBe(true);
    const es = generatePlan({ goal: "build", equipment: "gym", daysPerWeek: 2 }, exercises, "es");
    expect(es.lists[0].name.startsWith("Día 1 · ")).toBe(true);
    const en = generatePlan({ goal: "build", equipment: "gym", daysPerWeek: 2 }, exercises, "en");
    expect(en.lists[0].name.startsWith("Day 1 · ")).toBe(true);
  });

  it("leads with focus areas when selected", () => {
    const plan = generatePlan(
      { goal: "build", equipment: "gym", daysPerWeek: 3, focus: ["chest", "full-body"] },
      exercises,
    );
    expect(plan.lists.length).toBeGreaterThan(0);
    expect(plan.lists.length).toBeLessThanOrEqual(3);
  });

  it("skips days with no resolvable exercises", () => {
    const plan = generatePlan({ goal: "build", equipment: "gym", daysPerWeek: 3 }, []);
    expect(plan.lists).toEqual([]);
    expect(plan.weekdays).toEqual([]);
  });

  it("falls back to the gym track for unknown equipment and returns empty for unknown goals", () => {
    const unknownEquipment = generatePlan({ goal: "build", equipment: "kettlebell", daysPerWeek: 2 }, exercises);
    expect(unknownEquipment.lists.length).toBe(2);
    const unknownGoal = generatePlan({ goal: "unknown", equipment: "gym", daysPerWeek: 2 }, exercises);
    expect(unknownGoal).toEqual({ lists: [], weekdays: [] });
    expect(generatePlan({ goal: "build", equipment: "kettlebell", daysPerWeek: 2, focus: ["chest"] }, exercises).lists.length).toBeGreaterThan(0);
  });

  it("stops focusing after enough days and skips focus parts with no preset", () => {
    const several = generatePlan(
      { goal: "build", equipment: "kettlebell", daysPerWeek: 1, focus: ["chest", "back", "legs"] },
      exercises,
    );
    expect(several.lists.length).toBe(1);

    const noPreset = generatePlan(
      { goal: "build", equipment: "gym", daysPerWeek: 2, focus: ["nope"] },
      exercises,
    );
    expect(noPreset.lists.length).toBe(2);

    const nowhere = generatePlan(
      { goal: "unknown", equipment: "gym", daysPerWeek: 2, focus: ["chest"] },
      exercises,
    );
    expect(nowhere).toEqual({ lists: [], weekdays: [] });
  });

  it("falls back to empty goal and equipment strings when they are missing", () => {
    expect(generatePlan({ equipment: "gym", daysPerWeek: 2 }, exercises)).toEqual({ lists: [], weekdays: [] });
    expect(generatePlan({ goal: "build", daysPerWeek: 2 }, exercises).lists.length).toBe(2);
  });

  it("uses the legacy days field and defaults to three days when no count is set", () => {
    expect(generatePlan({ goal: "build", equipment: "gym", days: 2 }, exercises).lists.length).toBe(2);
    expect(generatePlan({ goal: "build", equipment: "gym", days: 0 }, exercises).lists.length).toBe(3);
  });
});
});

describe("planGenerator (part 2)", () => {
describe("lib coverage edges", () => {
it("covers plan generation with one day", () => {
    const plan = generatePlan({ goal: "build", equipment: "gym", daysPerWeek: 1 }, []);
    expect(plan).toEqual({ lists: [], weekdays: [] });
  });
  });
});
