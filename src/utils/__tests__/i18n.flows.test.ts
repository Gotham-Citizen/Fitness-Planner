import { afterEach, describe, expect, it, vi } from "vitest";

import { LANG_KEY, lazyLanguageBackend, storedLanguage } from "../i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("i18n flows", () => {
  it("returns no bundle for languages without a lazy chunk", () => {
    const callback = vi.fn();
    (lazyLanguageBackend.read as unknown as (
      lng: string,
      ns: string,
      cb: (err: unknown, data: unknown) => void,
    ) => void)("en", "translation", callback);
    expect(callback).toHaveBeenCalledWith(null, null);
  });

  it("falls back to English when reading the browser language throws", () => {
    localStorage.removeItem(LANG_KEY);
    vi.spyOn(navigator, "language", "get").mockImplementation(() => {
      throw new Error("no navigator language");
    });
    vi.spyOn(navigator, "languages", "get").mockImplementation(() => {
      throw new Error("no navigator languages");
    });
    expect(storedLanguage()).toBe("en");
  });

  it("falls back from navigator.language through languages and then English", () => {
    localStorage.removeItem(LANG_KEY);
    vi.spyOn(navigator, "language", "get").mockReturnValue("");
    const languages = vi.spyOn(navigator, "languages", "get").mockReturnValue(["es-MX"]);
    expect(storedLanguage()).toBe("es");
    languages.mockReturnValue(["zh-Hant"]);
    expect(storedLanguage()).toBe("zh");
    languages.mockReturnValue([]);
    expect(storedLanguage()).toBe("en");
    languages.mockReturnValue(undefined as never);
    expect(storedLanguage()).toBe("en");
  });
});
