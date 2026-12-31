import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_SECS,loadEnabled, loadSecs, normalizeSecs } from "../molecules/RestTimer/restTimerModel";

import "../../utils/i18n";

describe("restTimerModel (part 1)", () => {
beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("restTimerModel", () => {
it("loads the enabled flag with defaults", () => {
    expect(loadEnabled("ex1")).toBe(true);
    localStorage.setItem("rest-enabled-ex1", "1");
    expect(loadEnabled("ex1")).toBe(true);
    localStorage.setItem("rest-enabled-ex1", "0");
    expect(loadEnabled("ex1")).toBe(false);
  });

it("loads stored seconds within bounds and falls back otherwise", () => {
    expect(loadSecs("ex1")).toBe(60);
    localStorage.setItem("rest-secs-ex1", "45");
    expect(loadSecs("ex1")).toBe(45);
    localStorage.setItem("rest-secs-ex1", "2");
    expect(loadSecs("ex1")).toBe(60);
    localStorage.setItem("rest-secs-ex1", "2000");
    expect(loadSecs("ex1")).toBe(60);
    localStorage.setItem("rest-secs-ex1", "abc");
    expect(loadSecs("ex1")).toBe(60);
  });

it("normalizes controlled durations", () => {
    expect(normalizeSecs("90")).toBe(90);
    expect(normalizeSecs(2)).toBe(5);
    expect(normalizeSecs(5000)).toBe(1800);
    expect(normalizeSecs("abc")).toBe(60);
    expect(normalizeSecs(undefined)).toBe(60);
  });
  });
});

describe("restTimerModel (part 2)", () => {
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("remaining simple gaps", () => {
it("falls back to defaults when rest settings storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(loadEnabled(1)).toBe(true);
    expect(loadSecs(1)).toBe(DEFAULT_SECS);
  });
  });
});
