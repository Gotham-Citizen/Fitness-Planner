import { act,renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAppTheme } from "../useAppTheme";

describe("useAppTheme (part 1)", () => {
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
it("useAppTheme updates the theme-color meta when present", () => {
    const meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
    renderHook(() => useAppTheme());
    expect(meta.hasAttribute("content")).toBe(true);
    meta.remove();
  });

it("useAppTheme works without a theme-color meta", () => {
    const { result } = renderHook(() => useAppTheme());
    expect(result.current.theme).toBeTruthy();
    expect(document.querySelector('meta[name="theme-color"]')).toBeNull();
  });
  });
});

describe("useAppTheme (part 2)", () => {
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("simple hooks", () => {
it("owns the app theme and cycles themes", () => {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
    const { result } = renderHook(() => useAppTheme());
    expect(result.current.theme).toBe("dark");
    act(() => result.current.handlePickTheme("forest"));
    expect(result.current.theme).toBe("forest");
    act(() => result.current.handlePickTheme("nope"));
    expect(result.current.theme).toBe("forest");
    act(() => result.current.handleToggleTheme());
    expect(result.current.theme).toBe("violet");
    expect(document.documentElement.dataset.theme).toBe("violet");
    expect(document.documentElement.dataset.scheme).toBe("light");
    meta.remove();
  });
  });
});
