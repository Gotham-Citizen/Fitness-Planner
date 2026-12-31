import { afterEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_THEME, isValidTheme, loadStoredTheme, normalizeTheme, persistTheme, THEME_STORAGE_KEY, THEMES, themeScheme } from "../themes";

describe("themes (part 1)", () => {
describe("utils", () => {
it("manages themes", () => {
    expect(THEMES.length).toBe(6);
    expect(DEFAULT_THEME).toBe("dark");
    expect(isValidTheme("forest")).toBe(true);
    expect(isValidTheme("nope")).toBe(false);
    expect(normalizeTheme("iron")).toBe("iron");
    expect(normalizeTheme("nope")).toBe("dark");
    expect(normalizeTheme(null)).toBe("dark");
    expect(themeScheme("light")).toBe("light");
    expect(themeScheme("nope")).toBe("dark");

    localStorage.clear();
    persistTheme("forest");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("forest");
    expect(loadStoredTheme()).toBe("forest");
    persistTheme("bad");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    localStorage.clear();
    expect(loadStoredTheme()).toBe("dark");
  });
  });
});

describe("themes (part 2)", () => {
afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("themes branch coverage", () => {
  it("falls back to default when system prefers dark or matchMedia is unavailable", () => {
    localStorage.removeItem("fitness-planner-theme");
    vi.stubGlobal("matchMedia", undefined as unknown as typeof window.matchMedia);
    expect(loadStoredTheme()).toBe("dark");

    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia);
    expect(loadStoredTheme()).toBe("dark");
  });

  it("uses light system theme when preferred and no stored theme exists", () => {
    localStorage.removeItem("fitness-planner-theme");
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })) as unknown as typeof window.matchMedia);
    expect(loadStoredTheme()).toBe("light");
  });

  it("normalizes and persists invalid values", () => {
    expect(normalizeTheme("nope")).toBe("dark");
    expect(normalizeTheme(undefined)).toBe("dark");
    persistTheme("nope");
    expect(localStorage.getItem("fitness-planner-theme")).toBe("dark");
    expect(themeScheme("missing")).toBe("dark");
  });
});
});
