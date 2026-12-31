import { describe, expect, it } from "vitest";

import { firstScheduledWorkout, nextOccurrenceISO, orderedWeekdays, REST_DAY_VALUE, todayEntry, weekdayFromISODate, weekdayName } from "../schedule";

describe("schedule (part 1)", () => {
const lists = [{ id: "l1" }, { id: "l2" }];

describe("schedule", () => {
  it("orders weekdays from the chosen start", () => {
    expect(orderedWeekdays()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(orderedWeekdays(1)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(orderedWeekdays(99)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("formats weekday names and reads ISO weekdays", () => {
    expect(weekdayName(0, "en")).toBe("Sunday");
    expect(weekdayName(1, "en")).toBe("Monday");
    expect(weekdayFromISODate("2026-01-11")).toBe(0);
    expect(weekdayFromISODate("bad")).toBeNull();
    expect(weekdayFromISODate(null)).toBeNull();
  });

  it("finds the next occurrence of a weekday", () => {
    const wed = new Date(2026, 0, 14, 15, 0, 0);
    expect(nextOccurrenceISO(3, wed)).toBe("2026-01-14");
    expect(nextOccurrenceISO(0, wed)).toBe("2026-01-18");
    expect(nextOccurrenceISO(99, wed)).toBe("2026-01-18");
    expect(REST_DAY_VALUE).toBe("__rest");
  });

  it("resolves today's fixed entry", () => {
    const wed = new Date(2026, 0, 14, 12);
    const fixed = { mode: "fixed" as const, fixed: { "3": "l1" } };
    expect(todayEntry(fixed, wed)).toEqual({ type: "workout", listId: "l1" });
    expect(todayEntry({ mode: "fixed", fixed: {} }, wed)).toEqual({ type: "rest" });
    expect(todayEntry(null, wed)).toBeNull();
    expect(todayEntry({ mode: "unsupported" } as never, wed)).toBeNull();
  });

  it("resolves today's rotation entry", () => {
    const wed = new Date(2026, 0, 14, 12);
    const rotation = {
      mode: "rotation" as const,
      rotation: [{ type: "workout" as const, listId: "l1" }, { type: "rest" as const }],
      rotationStartedAt: "2026-01-12",
    };
    expect(todayEntry(rotation, new Date(2026, 0, 12, 12))).toEqual({ type: "workout", listId: "l1" });
    expect(todayEntry(rotation, new Date(2026, 0, 13, 12))).toEqual({ type: "rest" });
    expect(todayEntry(rotation, wed)).toEqual({ type: "workout", listId: "l1" });
    expect(todayEntry({ mode: "rotation", rotation: [] }, wed)).toBeNull();
    expect(todayEntry({ mode: "rotation", rotationStartedAt: "bad" }, wed)).toBeNull();
  });

  it("finds the first scheduled workout", () => {
    const fixed = { mode: "fixed" as const, weekStartsOn: 1, fixed: { "1": "missing", "2": "l2" } };
    expect(firstScheduledWorkout(fixed, lists)).toEqual({ id: "l2" });
    expect(firstScheduledWorkout(fixed, [])).toBeNull();

    const rotation = {
      mode: "rotation" as const,
      rotation: [{ type: "rest" as const }, { type: "workout" as const, listId: "l1" }],
    };
    expect(firstScheduledWorkout(rotation, lists)).toEqual({ id: "l1" });
    expect(firstScheduledWorkout(null, lists)).toBeNull();
    expect(firstScheduledWorkout({ mode: "unsupported" } as never, lists)).toBeNull();
  });
});
});

describe("schedule (part 2)", () => {
describe("lib coverage edges", () => {
it("covers sparse schedules and fallbacks", () => {
    expect(weekdayFromISODate("2026-01-05")).toBe(1);
    expect(weekdayFromISODate(null)).toBeNull();
    const sparseRotation = new Array(1) as { type: "rest" }[];
    expect(
      todayEntry(
        { mode: "rotation", rotation: sparseRotation, rotationStartedAt: "2026-01-01" },
        new Date(2026, 0, 2),
      ),
    ).toBeNull();
    expect(
      todayEntry(
        { mode: "rotation", rotation: [{ type: "rest" }], rotationStartedAt: "bad-date" },
        new Date(2026, 0, 2),
      ),
    ).toBeNull();
    expect(
      firstScheduledWorkout(
        { mode: "rotation", rotation: null as unknown as { type: "rest" }[] },
        null as unknown as [],
      ),
    ).toBeNull();
    expect(firstScheduledWorkout(null)).toBeNull();
  });
  });
});
