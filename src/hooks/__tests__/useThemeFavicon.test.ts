import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useThemeFavicon } from "../useThemeFavicon";

describe("useThemeFavicon (part 1)", () => {
beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
});

describe("batch 1 hooks", () => {
it("useThemeFavicon rewrites the icon link when the theme colors resolve", () => {
    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      getPropertyValue: () => "#123456",
    } as never);
    const link = document.createElement("link");
    link.setAttribute("rel", "icon");
    document.head.appendChild(link);
    renderHook(() => useThemeFavicon("dark"));
    expect(link.getAttribute("href")).toMatch(/^data:image\/svg\+xml/);
    link.remove();
  });

it("useThemeFavicon leaves the static icon when no colors resolve", () => {
    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      getPropertyValue: () => "",
    } as never);
    const link = document.createElement("link");
    link.setAttribute("rel", "icon");
    link.setAttribute("href", "/favicon.svg");
    document.head.appendChild(link);
    renderHook(() => useThemeFavicon("light"));
    expect(link.getAttribute("href")).toBe("/favicon.svg");
    link.remove();
  });
  });
});

describe("useThemeFavicon (part 2)", () => {
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("simple hooks", () => {
it("updates the favicon from CSS variables", () => {
    const link = document.createElement("link");
    link.rel = "icon";
    document.head.appendChild(link);
    const original = window.getComputedStyle;
    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      getPropertyValue: (name: string) => (name === "--logo-disc" ? "#fff" : name === "--logo-bar" ? "#000" : "#f00"),
    } as CSSStyleDeclaration);
    renderHook(() => useThemeFavicon("dark"));
    expect(link.getAttribute("href")).toContain("data:image/svg+xml");
    window.getComputedStyle = original;
    link.remove();
  });
  });
});
