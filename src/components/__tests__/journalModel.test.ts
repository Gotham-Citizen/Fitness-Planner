import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { formatLong, formatTime } from "../organisms/WorkoutJournalView/journalModel";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("journalModel branches", () => {
it("returns empty strings for missing time and date keys", () => {
    expect(formatTime()).toBe("");
    expect(formatTime(null)).toBe("");
    expect(formatLong()).toBe("");
    expect(formatLong(null)).toBe("");
  });
  });
