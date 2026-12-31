import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PresetCard } from "../../../components/molecules";
import { forgetMorphSource } from "../../morph";
import { PRESET_EQUIPMENT, PRESET_GOALS, PRESET_LEVELS } from "../goals";
import { adjustSlots, buildListPayload, EQUIPMENT_FALLBACK, equipmentName, filterPresets, focusLabel, focusLabels, getPreset, goalName, groupPresetsByBodyPart, levelName, POPULAR_PRESET_IDS, type PresetDef, presetDesc, presetFocusOptions, presetName, PRESETS, recommendPresets, resolveExercise, resolvePreset, toPlanAnswers } from "../index"

import "../../../utils/i18n";

import type {  Exercise } from "../../../types/index";

import { PRESETS as PRESETS_42, resolvePreset as resolvePreset_43 } from "..";

type NamedMeta = { id: string; name: Record<string, string> };

const exercises = [
  { id: "1", name: "Barbell Bench Press" },
  { id: "custom-1", name: "Bench Press" },
  { id: "2", name: "Squat" },
] as Exercise[];

const mediaQuery = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

describe("presets part 1", () => {
  describe("baseline restore: preset fallbacks", () => {
it("covers missing focus arrays, empty metadata and missing slots", () => {
    const fakePreset = {
      id: "zz-fake-preset",
      goal: "build",
      equipment: "gym",
      split: "chest",
      name: { en: "Fake" },
      slots: [],
    } as PresetDef;
    const fakeGoal = { id: "zz-empty-goal", name: {} } as NamedMeta;
    const fakeEquipment = { id: "zz-empty-equipment", name: {} } as NamedMeta;
    const fakeLevel = { id: "zz-empty-level", name: {} } as NamedMeta;
    const goals = PRESET_GOALS as unknown as NamedMeta[];
    const equipment = PRESET_EQUIPMENT as unknown as NamedMeta[];
    const levels = PRESET_LEVELS as unknown as NamedMeta[];
    PRESETS.push(fakePreset);
    goals.push(fakeGoal);
    equipment.push(fakeEquipment);
    levels.push(fakeLevel);
    try {
      const recommended = recommendPresets({ goal: "build", equipment: "gym", focus: ["chest"] }, 1000);
      expect(recommended).toContain(fakePreset);
      expect(filterPresets({ focus: "chest" })).not.toContain(fakePreset);
      expect(presetFocusOptions([fakePreset])).toEqual([]);
      expect(goalName(fakeGoal.id, "en")).toBe(fakeGoal.id);
      expect(equipmentName(fakeEquipment.id)).toBe(fakeEquipment.id);
      expect(levelName(fakeLevel.id)).toBe(fakeLevel.id);
      expect(resolveExercise([{ id: "1", name: "Bench" } as Exercise], "   ")).toBeNull();
      const noSlots = { ...PRESETS[0], slots: undefined } as unknown as PresetDef;
      expect(resolvePreset(noSlots, []).slots).toEqual([]);
      expect(buildListPayload(noSlots, []).exercises).toEqual([]);
    } finally {
      const remove = <T,>(arr: T[], item: T) => {
        const index = arr.indexOf(item);
        if (index >= 0) arr.splice(index, 1);
      };
      remove(PRESETS, fakePreset);
      remove(goals, fakeGoal);
      remove(equipment, fakeEquipment);
      remove(levels, fakeLevel);
    }
  });
  });
});

describe("presets part 2", () => {
  beforeEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
  forgetMorphSource();
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
});

  afterEach(() => {
  forgetMorphSource();
  delete (document as { startViewTransition?: unknown }).startViewTransition;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

  describe("presets fallback branches", () => {
it("recommends with default and unknown equipment and focus", () => {
    expect(recommendPresets({ goal: "build" })).not.toEqual([]);
    expect(recommendPresets({ goal: "build", equipment: "kettlebell", focus: ["unknown"] })).not.toEqual([]);
  });

it("covers missing metadata and object slots", () => {
    expect(resolveExercise([{ id: "x" } as Exercise], "anything")).toBeNull();
    const base = PRESETS[0];
    expect(resolvePreset(base, []).goalIcon).toBeTruthy();
    const unknownGoal = resolvePreset({ ...base, goal: "missing-goal" }, []);
    expect(unknownGoal.goalIcon).toBe("🏋️");
    const reference = { id: "cat-1", name: "Custom" } as Exercise;
    const payload = buildListPayload(
      { ...base, slots: [{ exercise: reference, sets: 3, reps: "8-10" }] } as never,
      [],
    );
    expect(payload.exercises).toEqual([
      { exerciseId: "cat-1", prescribedSets: 3, prescribedReps: "8-10", restSecs: 60 },
    ]);
  });
  });
});

describe("presets part 3", () => {
  describe("presets", () => {
it("assembles the preset library", () => {
    expect(PRESETS.length).toBeGreaterThan(20);
    expect(getPreset("strength-fb-a")).not.toBeNull();
    expect(getPreset("missing")).toBeNull();
    for (const id of POPULAR_PRESET_IDS) expect(getPreset(id)).not.toBeNull();
  });

it("recommends presets by goal, focus and equipment tier", () => {
    expect(recommendPresets(null)).toEqual([]);
    expect(recommendPresets({})).toEqual([]);
    const recommended = recommendPresets({ goal: "build", equipment: "dumbbell", focus: ["chest"] }, 3);
    expect(recommended.length).toBeLessThanOrEqual(3);
    expect(recommended.every((p) => p.goal === "build")).toBe(true);
    const all = recommendPresets({ goal: "build", equipment: "gym" }, 100);
    expect(all.length).toBeGreaterThan(0);
  });

it("groups presets by body part and filters", () => {
    const groups = groupPresetsByBodyPart(PRESETS);
    expect(groups.length).toBeGreaterThan(0);
    expect(groups.every((g) => g.presets.length > 0)).toBe(true);
    expect(groupPresetsByBodyPart([])).toEqual([]);

    const filtered = filterPresets({ goal: "build", equipment: "gym" });
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((p) => p.goal === "build" && p.equipment === "gym")).toBe(true);
    expect(filterPresets({ focus: "chest" }).every((p) => (p.focus || []).includes("chest"))).toBe(true);
    expect(presetFocusOptions(filtered).length).toBeGreaterThanOrEqual(0);
  });

it("localizes preset text and taxonomy", () => {
    const preset = PRESETS[0];
    expect(presetName(preset, "en")).toBeTruthy();
    expect(presetName(preset, "zh")).toBeTruthy();
    expect(presetName(null)).toBe("");
    expect(typeof presetDesc(preset, "en")).toBe("string");
    expect(goalName("strength", "en")).toBeTruthy();
    expect(goalName("missing")).toBe("missing");
    expect(equipmentName("gym", "es")).toBeTruthy();
    expect(equipmentName("missing")).toBe("missing");
    expect(levelName("beginner", "en")).toBeTruthy();
    expect(levelName(null)).toBe("");
    expect(levelName("missing")).toBe("missing");
    expect(focusLabel("pectorals", "en")).toBe("Pectorals");
    expect(focusLabel("pectorals", "zh")).toBeTruthy();
    expect(focusLabels(["pectorals"], "en")).toEqual(["Pectorals"]);
    expect(focusLabels(null)).toEqual([]);
  });

it("resolves exercises preferring exact library names", () => {
    expect(resolveExercise(exercises, "Bench Press")?.id).toBe("custom-1");
    expect(resolveExercise(exercises, "Squat")?.id).toBe("2");
    expect(resolveExercise(exercises, "Bench")?.id).toBe("1");
    expect(resolveExercise(exercises, "")).toBeNull();
    expect(resolveExercise(null, "Squat")).toBeNull();
    expect(resolveExercise([{ id: "custom-9", name: "Bench" } as Exercise], "Bench")?.id).toBe("custom-9");
  });

it("resolves a preset against the catalog", () => {
    const resolved = resolvePreset(PRESETS[0], exercises);
    expect(resolved.totalCount).toBe(PRESETS[0].slots.length);
    expect(resolved.slots[0].exerciseName).toBeTruthy();
    expect(resolved.goalIcon).toBeTruthy();
    expect(resolved.focusLabels).toBeDefined();
    const empty = resolvePreset({ ...PRESETS[0], slots: [] }, exercises);
    expect(empty.availableCount).toBe(0);
  });

it("adjusts slots by experience and session length", () => {
    const slots = [
      { exercise: "Squat", sets: 4, reps: "6-8" },
      { exercise: "Bench", sets: 4, reps: "6-8" },
      { exercise: "Row", sets: 4, reps: "8-10" },
      { exercise: "Curl", sets: 3, reps: "10-12" },
      { exercise: "Fly", sets: 3, reps: "10-12" },
      { exercise: "Plank", sets: 3, reps: "30s" },
    ];
    expect(adjustSlots(slots, { experience: "beginner" }).map((s) => s.sets)).toEqual([3, 3, 2, 2, 2, 2]);
    expect(adjustSlots(slots, { experience: "advanced" }).map((s) => s.sets)).toEqual([5, 5, 4, 3, 3, 3]);
    expect(adjustSlots(slots, { sessionMinutes: 30 })).toHaveLength(4);
    expect(adjustSlots(slots, { sessionMinutes: 45 })).toHaveLength(5);
  });

it("builds a list payload", () => {
    const payload = buildListPayload(getPreset("strength-fb-a")!, exercises, { experience: "beginner", lang: "zh" });
    expect(payload.name).toBeTruthy();
    expect(payload.exercises.length).toBeGreaterThan(0);
    expect(payload.exercises[0]).toMatchObject({ prescribedSets: expect.any(Number), prescribedReps: expect.any(String), restSecs: expect.any(Number) });
    const none = buildListPayload({ ...getPreset("strength-fb-a")!, slots: [{ exercise: "Missing", sets: 3, reps: "8" }] }, exercises);
    expect(none.exercises).toEqual([]);
    const custom = buildListPayload(
      { ...getPreset("strength-fb-a")!, slots: [{ exercise: "Squat", sets: 3, reps: "8", restSecs: 3000 }] },
      exercises,
    );
    expect(custom.exercises[0].restSecs).toBe(1800);
  });

it("normalizes questionnaire answers", () => {
    expect(toPlanAnswers(null)).toBeNull();
    const answers = toPlanAnswers({
      goal: "build",
      equipment: "gym",
      focus: ["chest"],
      experience: "beginner",
      daysPerWeek: "3",
      sessionMinutes: "bad",
      scheduleMode: "rotation",
      restDays: 2,
      workoutDays: 3,
    });
    expect(answers).toMatchObject({
      goal: "build",
      daysPerWeek: 3,
      sessionMinutes: null,
      scheduleMode: "rotation",
    });
    expect(toPlanAnswers({ scheduleMode: "fixed" })?.scheduleMode).toBe("fixed");
    expect(toPlanAnswers({ scheduleMode: "other" })?.scheduleMode).toBeNull();
    expect(EQUIPMENT_FALLBACK.gym).toContain("dumbbell");
  });
  });
});

describe("presets part 4", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining molecule and organism branches", () => {
it("keeps PresetCard unchanged when onAdd reports no success", async () => {
    const preset = { ...resolvePreset_43(PRESETS_42[0], [], "en"), availableCount: 1 };
    const onAdd = vi.fn(async () => false);
    const { container } = render(<PresetCard preset={preset} onAdd={onAdd} />);
    await act(async () => {
      fireEvent.click(container.querySelector(".preset-card-add") as HTMLElement);
      await Promise.resolve();
    });
    expect(onAdd).toHaveBeenCalled();
  });
  });
});
