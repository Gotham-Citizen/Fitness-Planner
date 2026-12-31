import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { formatRestSecs } from "../molecules";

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

describe("batch 1 molecule branches", () => {
it("formatRestSecs rejects zero", () => {
    expect(formatRestSecs(0)).toBe("0s");
  });
  });
