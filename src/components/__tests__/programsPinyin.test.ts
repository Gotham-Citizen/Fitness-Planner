import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getPinyinFields,matchesPinyin } from "../organisms/ProgramsView/programsPinyin";

import type { PresetDef } from "../../lib/presets/index";
import "../../utils/i18n";

describe("programsPinyin (part 1)", () => {
const presetWithZh = (zh?: string) =>
  ({ name: zh === undefined ? {} : { zh } }) as unknown as PresetDef;

describe("programsPinyin branches", () => {
  it("rejects missing presets and names, then matches full pinyin and initials", () => {
    expect(matchesPinyin(null, "wt")).toBe(false);
    expect(matchesPinyin(undefined, "wt")).toBe(false);
    expect(matchesPinyin(presetWithZh(), "wt")).toBe(false);
    expect(matchesPinyin(presetWithZh(""), "wt")).toBe(false);

    expect(matchesPinyin(presetWithZh("卧推"), "wo")).toBe(true);
    expect(matchesPinyin(presetWithZh("卧推"), "wt")).toBe(true);
    expect(matchesPinyin(presetWithZh("卧推"), "zzz")).toBe(false);
    // Second lookup hits the in-memory pinyin cache.
    expect(matchesPinyin(presetWithZh("卧推"), "wotui")).toBe(true);
  });
});
});

describe("programsPinyin (part 2)", () => {
beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("programsPinyin branches", () => {
it("handles missing names and matches full pinyin or initials", () => {
    expect(getPinyinFields("")).toEqual({ full: "", initials: "" });
    expect(matchesPinyin(null, "wo")).toBe(false);
    expect(matchesPinyin({ name: {} } as never, "wo")).toBe(false);
    expect(matchesPinyin({ name: { zh: "" } } as never, "wo")).toBe(false);

    const preset = { name: { zh: "卧推" } } as never;
    expect(matchesPinyin(preset, "wo")).toBe(true);
    expect(matchesPinyin(preset, "wt")).toBe(true);
    expect(matchesPinyin(preset, "zzz")).toBe(false);
    // Second lookup comes from the cache.
    expect(matchesPinyin(preset, "wo")).toBe(true);
    expect(getPinyinFields("卧推").initials).toBe("wt");
  });
  });
});
