import { describe, expect, it } from "vitest";

import {
  canonicalEquipment,
  CUSTOM_EQUIPMENT_KEY,
  groupExercisesByEquipment,
  isCustomExercise,
} from "../equipmentGroups";

describe("equipmentGroups", () => {
  it("canonicalizes equipment values", () => {
    expect(CUSTOM_EQUIPMENT_KEY).toBe("custom");
    expect(canonicalEquipment("")).toBe("body weight");
    expect(canonicalEquipment("Olympic Barbell")).toBe("barbell");
    expect(canonicalEquipment("assisted")).toBe("body weight");
    expect(canonicalEquipment("dumbbell")).toBe("dumbbell");
    expect(canonicalEquipment("unknown gear")).toBe("other");
  });

  it("detects custom exercises from any ownership field", () => {
    expect(isCustomExercise(null)).toBe(false);
    expect(isCustomExercise({})).toBe(false);
    expect(isCustomExercise({ user_id: "u1" })).toBe(true);
    expect(isCustomExercise({ userId: "u1" })).toBe(true);
    expect(isCustomExercise({ isCustom: true })).toBe(true);
  });

  it("groups exercises by canonical equipment and custom key", () => {
    const groups = groupExercisesByEquipment([
      { id: 1, equipment: "olympic barbell" },
      { id: 2, equipment: "barbell" },
      { id: 3, equipment: "dumbbell" },
      { id: 4, equipment: "dumbbell", user_id: "u1" },
    ]);
    const byKey = Object.fromEntries(groups.map((g) => [g.key, g.exercises.map((e) => e.id)]));
    expect(byKey.barbell).toEqual([1, 2]);
    expect(byKey.dumbbell).toEqual([3]);
    expect(byKey.custom).toEqual([4]);
    expect(groupExercisesByEquipment(null)).toEqual([]);
  });
});
