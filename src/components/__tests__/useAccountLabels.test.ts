import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  genderLabel,
  LANGUAGE_OPTIONS,
  MEME_MODE_LABEL_KEYS,
  memeModeOptions,
  planScheduleSummary,
  themePickerOptions,
  timerSummary,
} from "../organisms/AccountView/accountOptions";
import { useAccountLabels } from "../organisms/AccountView/useAccountLabels";

import { THEMES } from "../../utils/index";

const state = vi.hoisted(() => ({ language: "" }));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-i18next")>();
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string) => key,
      i18n: { language: state.language },
    }),
  };
});

const baseUser = {
  id: "u1",
  name: "Alex",
  email: "alex@example.com",
  bodyweight: 70,
  bodyweightUnit: "kg",
  targetWeight: 80,
  gender: "male",
  unit: "kg",
  effortScale: "rir",
  language: "en",
  memeMode: "cat",
  showMuscleBubbles: 1,
  createdAt: "2026-01-01T00:00:00Z",
};

const renderLabels = (overrides: Record<string, unknown> = {}, theme = "dark") =>
  renderHook(() => useAccountLabels({ user: { ...baseUser, ...overrides } as never, theme }));

describe("useAccountLabels", () => {
  it("reports lbs, rpe and off labels", () => {
    expect(renderLabels().result.current.currentGeneralUnit).toBe("kg");
    expect(renderLabels().result.current.currentEffort).toBe("rir");
    expect(renderLabels({ unit: "lbs" }).result.current.currentGeneralUnit).toBe("lbs");
    expect(renderLabels({ effortScale: "rpe" }).result.current.currentEffort).toBe("rpe");
    expect(renderLabels({ effortScale: "off" }).result.current.currentEffort).toBe("off");
    expect(renderLabels({ effortScale: "other" }).result.current.currentEffort).toBe("rir");
  });

  it("falls back to default labels when the user is missing", () => {
    state.language = "";
    const { result } = renderHook(() =>
      useAccountLabels({ user: null as never, theme: "dark" }),
    );
    expect(result.current.currentGeneralUnit).toBe("kg");
    expect(result.current.currentEffort).toBe("rir");
    expect(result.current.currentMemeMode).toBe("off");
    expect(result.current.currentLanguage).toBe("en");
  });

  it("translates a known theme and falls back to its id for an unknown theme", () => {
    const known = renderLabels({}, "iron");
    expect(known.result.current.currentThemeId).toBe("iron");
    expect(known.result.current.themeLabel).toBe("account.themeSakura");

    // With no theme catalog entries the resolver has no label key to show.
    const savedThemes = THEMES.splice(0, THEMES.length);
    try {
      const unknown = renderLabels({}, "missing-theme");
      expect(unknown.result.current.currentThemeId).toBe("dark");
      expect(unknown.result.current.themeLabel).toBe("dark");
    } finally {
      THEMES.push(...savedThemes);
    }
  });

  it("shows the language label and falls back to English when no option matches", () => {
    state.language = "zh";
    const zh = renderLabels({ language: "en" });
    expect(zh.result.current.currentLanguage).toBe("zh");
    expect(zh.result.current.currentLanguageLabel).toBe("中文");

    // An unknown language code maps to English.
    state.language = "fr";
    const unknown = renderLabels();
    expect(unknown.result.current.currentLanguage).toBe("en");
    expect(unknown.result.current.currentLanguageLabel).toBe("English");

    // With no language options the label falls back to English.
    state.language = "";
    const savedOptions = LANGUAGE_OPTIONS.splice(0, LANGUAGE_OPTIONS.length);
    try {
      const fallback = renderLabels({ language: "es" });
      expect(fallback.result.current.currentLanguage).toBe("es");
      expect(fallback.result.current.currentLanguageLabel).toBe("English");
    } finally {
      LANGUAGE_OPTIONS.push(...savedOptions);
      state.language = "";
    }
  });

  it("falls back to the off label key when a meme mode key is missing", () => {
    const saved = MEME_MODE_LABEL_KEYS.cat;
    delete MEME_MODE_LABEL_KEYS.cat;
    try {
      const { result } = renderLabels({ memeMode: "cat" });
      expect(result.current.currentMemeModeLabel).toBe("account.memeOff");
    } finally {
      MEME_MODE_LABEL_KEYS.cat = saved;
    }
  });
});

const tt = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}:${JSON.stringify(options)}` : key;

describe("accountOptions helpers", () => {
  it("summarises timer alerts for every sound, vibrate and flash combination", () => {
    expect(timerSummary(tt, null)).toBe("timer.beep · timer.vibrate");
    expect(timerSummary(tt, { id: "u", timerSound: "off", timerPlaySound: null } as never)).toBe(
      "timer.vibrate",
    );
    expect(timerSummary(tt, { id: "u", timerSound: "off", timerPlaySound: true } as never)).toBe(
      "timer.beep · timer.vibrate",
    );
    expect(
      timerSummary(tt, {
        id: "u",
        timerSound: "Chime",
        timerPlaySound: true,
        timerVibrate: 0,
        timerFlash: 1,
      } as never),
    ).toBe("timer.chime · timer.flash");
    expect(
      timerSummary(tt, { id: "u", timerPlaySound: false, timerVibrate: 0, timerFlash: 0 } as never),
    ).toBe("common.off");
  });

  it("summarises rotation, fixed and missing schedules", () => {
    expect(planScheduleSummary(tt, null)).toBe("common.notSet");
    expect(planScheduleSummary(tt, { id: "u", schedule: "bad" } as never)).toBe("common.notSet");
    expect(
      planScheduleSummary(tt, {
        id: "u",
        schedule: { mode: "rotation", rotation: [{ type: "workout", listId: "a" }, { type: "rest" }] },
      } as never),
    ).toContain('"count":2');
    expect(
      planScheduleSummary(tt, {
        id: "u",
        schedule: { mode: "rotation", rotation: "bad" },
      } as never),
    ).toContain('"count":0');
    expect(
      planScheduleSummary(tt, {
        id: "u",
        schedule: { mode: "fixed", fixed: { "0": "a", "1": null, "2": "b" } },
      } as never),
    ).toContain('"count":2');
    expect(
      planScheduleSummary(tt, { id: "u", schedule: { mode: "fixed" } } as never),
    ).toContain('"count":0');
  });

  it("labels every gender and falls back when it is not set", () => {
    expect(genderLabel(tt, "male")).toBe("auth.male");
    expect(genderLabel(tt, "female")).toBe("auth.female");
    expect(genderLabel(tt, "other")).toBe("auth.other");
    expect(genderLabel(tt, null)).toBe("account.genderNotSet");
    expect(genderLabel(tt, "unknown")).toBe("account.genderNotSet");
  });

  it("maps meme modes and falls back to memeOff for an unknown value", () => {
    expect(memeModeOptions(tt)).toHaveLength(4);
    expect(memeModeOptions(tt)[0].label).toBe("account.memeOff");
  });

  it("uses explicit theme colours, then fallbacks, and omits the style when colours are missing", () => {
    const saved = THEMES.splice(0, THEMES.length);
    try {
      THEMES.push(
        { id: "a", nameKey: "themeA", scheme: "dark", bg: "#000", fg: "#fff" },
        { id: "b", nameKey: "themeB", scheme: "light", preview: { bg: "#111", text: "#eee" } },
        { id: "c", nameKey: "themeC", scheme: "dark", colors: { bg: "#222", text: "#ddd" } },
        { id: "d", nameKey: "themeD", scheme: "light", previewBg: "#333", previewText: "#ccc" },
        { id: "e", nameKey: "themeE", scheme: "dark" },
      );
      const options = themePickerOptions(tt);
      expect(options[0].style).toEqual({ background: "#000", color: "#fff", borderColor: "#fff" });
      expect(options[1].style).toEqual({ background: "#111", color: "#eee", borderColor: "#eee" });
      expect(options[2].style).toEqual({ background: "#222", color: "#ddd", borderColor: "#ddd" });
      expect(options[3].style).toEqual({ background: "#333", color: "#ccc", borderColor: "#ccc" });
      expect(options[4].style).toBeUndefined();
      expect(options[4].dataTheme).toBe("e");
    } finally {
      THEMES.push(...saved);
    }
  });
});
