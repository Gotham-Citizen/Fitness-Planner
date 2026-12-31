import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useAppLanguage } from "../useAppLanguage";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("simple hooks", () => {
it("syncs the account language into i18n", () => {
    const changeLanguage = vi.fn();
    const i18n = { language: "en", changeLanguage };
    const user = { id: "u1", language: "zh" } as never;
    const { rerender } = renderHook(({ u }) => useAppLanguage({ user: u, i18n }), { initialProps: { u: user } });
    expect(changeLanguage).toHaveBeenCalledWith("zh");
    expect(document.documentElement.lang).toBe("zh-CN");
    expect(localStorage.getItem("fitplan-lang")).toBe("zh");
    changeLanguage.mockClear();
    rerender({ u: { id: "u1", language: "zh" } as never });
    i18n.language = "zh";
    changeLanguage.mockClear();
    rerender({ u: { id: "u1", language: "en" } as never });
    expect(changeLanguage).toHaveBeenCalledWith("en");
  });

it("falls back to the stored language for guests without persisting", () => {
    localStorage.setItem("fitplan-lang", "es");
    const changeLanguage = vi.fn();
    const i18n = { language: "en", changeLanguage };
    renderHook(() => useAppLanguage({ user: null, i18n }));
    expect(changeLanguage).toHaveBeenCalledWith("es");
    expect(document.documentElement.lang).toBe("es");

    localStorage.clear();
    vi.spyOn(window.navigator, "language", "get").mockReturnValue("zh-CN");
    const guestChange = vi.fn();
    renderHook(() => useAppLanguage({ user: null, i18n: { language: "en", changeLanguage: guestChange } }));
    expect(guestChange).toHaveBeenCalledWith("zh");
    expect(localStorage.getItem("fitplan-lang")).toBeNull();
  });

it("skips the language change when i18n already matches", () => {
    const changeLanguage = vi.fn();
    const i18n = { language: "zh-CN", changeLanguage };
    renderHook(() =>
      useAppLanguage({ user: { id: "u1", language: "zh" } as never, i18n }),
    );
    expect(changeLanguage).not.toHaveBeenCalled();
    expect(localStorage.getItem("fitplan-lang")).toBeNull();
  });
  });
