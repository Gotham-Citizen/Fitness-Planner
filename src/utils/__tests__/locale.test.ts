import { describe, expect, it } from "vitest";

import { appLocale, localeFromI18n, normalizeLang } from "../locale";

describe("utils", () => {
it("normalizes languages and locales", () => {
    expect(normalizeLang("zh-CN")).toBe("zh");
    expect(normalizeLang("es")).toBe("es");
    expect(normalizeLang("fr")).toBe("en");
    expect(normalizeLang(null)).toBe("en");
    expect(appLocale("zh")).toBe("zh-CN");
    expect(appLocale("es")).toBe("es-ES");
    expect(appLocale("en")).toBe("en-US");
    expect(localeFromI18n({ language: "zh" })).toBe("zh-CN");
    expect(localeFromI18n(null)).toBe("en-US");
  });
  });
