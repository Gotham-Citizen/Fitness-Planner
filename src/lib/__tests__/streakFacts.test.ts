import { describe, expect, it, vi } from "vitest";

import {
  STREAK_FACT_DAYS,
  streakFactFor,
  streakPageTitle,
  streakTitle,
} from "../streakFacts";

const t = (key: string, options: Record<string, unknown>) => `${key}:${String(options.count ?? "")}`;

describe("streakFacts", () => {
  it("returns no fact before the first threshold", () => {
    expect(streakFactFor(0)).toBeNull();
    expect(streakFactFor(6)).toBeNull();
    expect(streakFactFor(Number.NaN)).toBeNull();
  });

  it("unlocks the highest fact reached", () => {
    expect(streakFactFor(7)).toContain("godwit");
    expect(streakFactFor(30)).toContain("Fruit flies");
    expect(streakFactFor(730)).toContain("salmon");
  });

  it("uses a translated list only when the length matches", () => {
    const facts = STREAK_FACT_DAYS.map((_, i) => `fact-${i}`);
    expect(streakFactFor(30, facts)).toBe("fact-2");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(streakFactFor(30, ["short"])).toContain("Fruit flies");
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("builds journal streak titles", () => {
    expect(streakTitle(3, t)).toBe("journal.streakTitle:3");
    expect(streakTitle(0, t)).toBe("journal.streakTitleEmpty:");
  });

  it("builds streak page titles with year milestones", () => {
    expect(streakPageTitle(3, 100, t)).toBe("journal.streakTitle:3");
    expect(streakPageTitle(3, 365, t)).toBe("journal.streakMilestoneYear:");
    expect(streakPageTitle(3, 730, t)).toBe("journal.streakMilestoneTwoYear:");
  });
});
