import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { forgetMorphSource } from "../../morph";
import { BODY_PART_TARGETS, bodyPartName, PRESET_BODY_PARTS, presetBodyPart, QUESTIONNAIRE_FOCUS } from "../bodyParts";
import { equipmentMeta, goalMeta, levelMeta, PRESET_GOALS, PRESET_LEVELS } from "../goals";
import { PRESETS } from "../index";



vi.mock("../localize", () => ({ localizedText: vi.fn(() => "") }));



describe("bodyParts part 1", () => {
  describe("bodyPartName without a localized name", () => {
  it("falls back to the part id", () => {
    expect(bodyPartName("chest", "fr")).toBe("chest");
  });
});
});

describe("bodyParts part 2", () => {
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
it("falls back for an unknown body part", () => {
    expect(bodyPartName("missing")).toBe("missing");
  });
  });
});

describe("bodyParts part 3", () => {
  describe("presets", () => {
it("exposes body-part and goal metadata", () => {
    expect(PRESET_BODY_PARTS.length).toBeGreaterThan(0);
    expect(BODY_PART_TARGETS.chest?.length).toBeGreaterThan(0);
    expect(bodyPartName("chest")).toBeTruthy();
    expect(PRESET_GOALS.length).toBeGreaterThan(0);
    expect(PRESET_LEVELS.length).toBeGreaterThan(0);
    expect(QUESTIONNAIRE_FOCUS.length).toBeGreaterThan(0);
    expect(goalMeta("strength")).toBeTruthy();
    expect(equipmentMeta("gym")).toBeTruthy();
    expect(levelMeta("beginner")).toBeTruthy();
    expect(goalMeta("missing")).toBeFalsy();
    expect(presetBodyPart(PRESETS[0])).toBeTruthy();
    expect(presetBodyPart(null)).toBe("full-body");
    expect(presetBodyPart(undefined)).toBe("full-body");
    expect(presetBodyPart({ split: null })).toBe("full-body");
    expect(presetBodyPart({ split: "unknown-split" })).toBe("full-body");
    expect(bodyPartName("missing-part")).toBe("missing-part");
  });
  });
});

describe("bodyParts part 4", () => {
  describe("baseline restore: body part name fallback", () => {
it("falls back to the part id when metadata has no text", () => {
    const first = PRESET_BODY_PARTS[0] as unknown as { name: Record<string, string> };
    const original = first.name;
    first.name = {};
    try {
      expect(bodyPartName(PRESET_BODY_PARTS[0].id)).toBe(PRESET_BODY_PARTS[0].id);
    } finally {
      first.name = original;
    }
  });
  });
});
