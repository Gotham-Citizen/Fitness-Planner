import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { parseRepsInput } from "../organisms/WorkoutSessionView/sessionModel";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
});

describe("batch 1 screen and session fallbacks", () => {
it("parseRepsInput handles a null value", () => {
    expect(parseRepsInput(null)).toBeNull();
    expect(parseRepsInput("10")).toBe(10);
  });
  });

describe("sessionModel branch edges", () => {
  it("parseRepsInput rejects unsafe integers", () => {
    expect(parseRepsInput("99999999999999999999")).toBeNull();
  });
});
