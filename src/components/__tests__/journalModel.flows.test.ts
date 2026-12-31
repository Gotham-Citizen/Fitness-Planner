import { describe, expect, it } from "vitest";

import { formatTime, round1 } from "../organisms/WorkoutJournalView/journalModel";

describe("journalModel flows", () => {
  it("rounds to one decimal and formats a real timestamp", () => {
    expect(round1(1.26)).toBe(1.3);
    expect(round1(2)).toBe(2);
    expect(formatTime("2026-01-01T10:00:00Z")).not.toBe("");
  });
});
