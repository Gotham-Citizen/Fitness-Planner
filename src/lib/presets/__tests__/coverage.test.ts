import { describe, expect, it, vi } from "vitest";

import { COVERAGE_PRESETS } from "../coverage";

const mocks = vi.hoisted(() => ({
  bodyParts: {
    PRESET_BODY_PARTS: [] as { id: string; name: Record<string, string> }[],
    QUESTIONNAIRE_FOCUS: ["mystery"],
    BODY_PART_TARGETS: {} as Record<string, string[]>,
  },
  goals: {
    PRESET_GOALS: [{ id: "strength" }],
    PRESET_EQUIPMENT: [{ id: "gym" }],
    goalMeta: () => null,
  },
}));

vi.mock("../bodyParts", () => mocks.bodyParts);
vi.mock("../goals", () => mocks.goals);

describe("coverage presets fallbacks", () => {
  it("falls back to the part id, empty tagline, no slots and no focus when data is missing", () => {
    const preset = COVERAGE_PRESETS.find((item) => item.id === "cv-strength-mystery-gym");
    expect(preset).toBeDefined();
    expect(preset?.name).toEqual({
      en: "mystery Strength",
      zh: "力量·mystery",
      es: "Fuerza: mystery",
    });
    expect(preset?.desc).toEqual({
      en: " Focus: mystery.",
      zh: "mystery专项：",
      es: ". Enfoque: mystery.",
    });
    expect(preset?.slots).toEqual([]);
    expect(preset?.focus).toEqual([]);
  });

  it("falls back to no slots when the equipment tier is missing from the pool", async () => {
    mocks.bodyParts.PRESET_BODY_PARTS = [{ id: "chest", name: { en: "Chest", zh: "胸部", es: "Pecho" } }];
    mocks.bodyParts.QUESTIONNAIRE_FOCUS = ["chest"];
    mocks.bodyParts.BODY_PART_TARGETS = { chest: ["pectorals"] };
    mocks.goals.PRESET_EQUIPMENT = [{ id: "mystery" }];
    vi.resetModules();
    const { COVERAGE_PRESETS: presets } = await import("../coverage");
    const preset = presets.find((item) => item.id === "cv-strength-chest-mystery");
    expect(preset?.slots).toEqual([]);
    expect(preset?.focus).toEqual(["pectorals"]);
    expect(preset?.name.en).toBe("Chest Strength");
  });

  it("reduces the sets on late strength slots and uses the goal style otherwise", async () => {
    mocks.bodyParts.PRESET_BODY_PARTS = [{ id: "chest", name: { en: "Chest", zh: "胸部", es: "Pecho" } }];
    mocks.bodyParts.QUESTIONNAIRE_FOCUS = ["chest"];
    mocks.bodyParts.BODY_PART_TARGETS = { chest: ["pectorals"] };
    mocks.goals.PRESET_GOALS = [{ id: "strength" }];
    mocks.goals.PRESET_EQUIPMENT = [{ id: "gym" }];
    mocks.goals.goalMeta = () => ({ tagline: { en: "Get strong", zh: "变强", es: "Fuerza" } }) as never;
    vi.resetModules();
    const { COVERAGE_PRESETS: presets } = await import("../coverage");
    const preset = presets.find((item) => item.id === "cv-strength-chest-gym");
    expect(preset?.slots).toHaveLength(5);
    expect(preset?.slots.slice(0, 3).map((slot) => slot.sets)).toEqual([3, 3, 3]);
    expect(preset?.slots.slice(3).map((slot) => slot.sets)).toEqual([2, 2]);
    expect(preset?.desc?.en).toContain("Get strong");
  });
});
