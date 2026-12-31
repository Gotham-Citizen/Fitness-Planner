import { describe, expect, it, vi } from "vitest";

import { CALORIE_COMPARISONS, calorieComparisonFor, kcalForSession } from "../calories";

describe("calories", () => {
  it("returns zero without bodyweight, duration or sets", () => {
    expect(kcalForSession({})).toEqual({ kcal: 0, met: 0 });
    expect(kcalForSession({ bodyKg: 70, minutes: 30, sets: [] })).toEqual({ kcal: 0, met: 0 });
  });

  it("estimates a loaded session from volume and duration", () => {
    const result = kcalForSession({
      bodyKg: 70,
      minutes: 30,
      sets: [
        { reps: 10, weightKg: 50, category: "chest", equipment: "barbell" },
        { reps: 10, weightKg: 50, category: "chest", equipment: "barbell" },
      ],
    });
    expect(result.kcal).toBeGreaterThan(0);
    expect(result.met).toBeGreaterThan(0);
  });

  it("estimates stretching and cardio workouts", () => {
    const stretch = kcalForSession({
      bodyKg: 60,
      minutes: 20,
      sets: [{ reps: 10, name: "Hamstring Stretch", category: "legs" }],
    });
    expect(stretch.kcal).toBeGreaterThan(0);

    const cardio = kcalForSession({
      bodyKg: 60,
      minutes: 20,
      sets: [{ reps: 20, name: "Jump Rope", category: "cardio", equipment: "rope" }],
    });
    expect(cardio.kcal).toBeGreaterThan(stretch.kcal);
  });

  it("builds the calorie comparison ladder", () => {
    expect(calorieComparisonFor(0)).toBeNull();
    expect(calorieComparisonFor(Number.NaN)).toBeNull();
    const rice = calorieComparisonFor(200);
    expect(rice?.slug).toBe("rice");
    expect(rice?.times).toBe(1);
    const nachos = calorieComparisonFor(2500);
    expect(nachos?.slug).toBe("nachos");
    expect(nachos?.times).toBe(2);
    const small = calorieComparisonFor(10);
    expect(small?.slug).toBe("apple");
    expect(small?.times).toBe(0);
  });

  it("accepts translated labels only when the length matches", () => {
    const labels = CALORIE_COMPARISONS.map((entry, i) => `item-${i}`);
    const translated = calorieComparisonFor(120, labels);
    expect(translated?.label).toBe("item-1");

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fallback = calorieComparisonFor(120, ["only one"]);
    expect(fallback?.label).toBe(CALORIE_COMPARISONS[1].label);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
