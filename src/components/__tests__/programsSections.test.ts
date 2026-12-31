import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getProgramSections, readProgramSectionsCache } from "../organisms/ProgramsView/programsSections";

import { POPULAR_PRESET_IDS } from "../../lib/presets/index";
import "../../utils/i18n";

import type {  Exercise } from "../../types/index";

describe("programsSections (part 1)", () => {
const matchMediaMock = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("programsSections duplicate preset ids", () => {
it("reuses a resolved preset when an id repeats", () => {
    const duplicate = POPULAR_PRESET_IDS[0];
    POPULAR_PRESET_IDS.push(duplicate);
    try {
      const sections = getProgramSections([], "en");
      expect(sections.popular.length).toBe(POPULAR_PRESET_IDS.length);
      expect(sections.popular[0]).toBe(sections.popular[sections.popular.length - 1]);
    } finally {
      POPULAR_PRESET_IDS.pop();
    }
  });
  });
});

describe("programsSections (part 2)", () => {
const mediaQuery = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const exercise: Exercise = {
  id: 1,
  name: "Bench Press",
  category: "chest",
  target: "pectorals",
  equipment: "barbell",
  difficulty: 2,
  image: "/media/chest.png",
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("programsSections", () => {
it("builds and caches sections per exercise array and language", () => {
    expect(readProgramSectionsCache(null, "en")).toBeUndefined();
    expect(getProgramSections(null, "en").recommended).toEqual([]);

    const exercises = [exercise];
    expect(readProgramSectionsCache(exercises, "en")).toBeUndefined();
    const en = getProgramSections(exercises, "en");
    expect(en.popular.length).toBeGreaterThan(0);
    expect(en.recommended).toEqual([]);
    expect(getProgramSections(exercises, "en")).toBe(en);
    expect(readProgramSectionsCache(exercises, "en")).toBe(en);

    const es = getProgramSections(exercises, "es");
    expect(es).not.toBe(en);
    expect(readProgramSectionsCache(exercises, "es")).toBe(es);
  });
  });
});
