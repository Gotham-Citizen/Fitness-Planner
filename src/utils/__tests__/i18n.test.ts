import { describe, expect, it } from "vitest";

import i18n, { clearStoredLanguage, LANG_KEY, normalizeLanguage, persistLanguage, storedLanguage, SUPPORTED_LANGUAGES } from "../i18n";

describe("barrels and entry modules", () => {
it("normalizes, stores and clears the UI language", () => {
    expect(SUPPORTED_LANGUAGES).toEqual(["en", "zh", "es"]);
    expect(normalizeLanguage("zh-TW")).toBe("zh");
    expect(normalizeLanguage("es-MX")).toBe("es");
    expect(normalizeLanguage("fr")).toBe("en");
    expect(normalizeLanguage(null)).toBe("en");

    localStorage.clear();
    persistLanguage("zh-CN");
    expect(localStorage.getItem(LANG_KEY)).toBe("zh");
    expect(document.documentElement.lang).toBe("zh-CN");
    expect(storedLanguage()).toBe("zh");
    clearStoredLanguage();
    expect(localStorage.getItem(LANG_KEY)).toBeNull();
    expect(typeof storedLanguage()).toBe("string");
  });

it("switches the shared i18n instance language", async () => {
    await i18n.changeLanguage("es");
    expect(i18n.language).toBe("es");
    await i18n.changeLanguage("en");
    expect(i18n.language).toBe("en");
  });
  });
