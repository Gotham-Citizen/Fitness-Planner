import { describe, expect, it, vi } from "vitest";

import {
  buildMonthGrid,
  dateKeyLocal,
  daysSinceLastWorkout,
  exerciseRecordTotal,
  groupCompletedByDate,
  monthStats,
  streakDays,
  streakSnapshotFromSessions,
  streakWeeks,
  todayKeyLocal,
  trailing30dProgressedCount,
  trailing30dWeightDelta,
  weekKeyLocal,
  weekStats,
  workoutDayTotal,
} from "../journal";

const NOW = new Date(2026, 5, 17, 12, 0, 0);
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h, 0, 0).toISOString();

const session = (completedAt: string | null, sets: Record<string, unknown>[] = []) =>
  ({ id: `${completedAt}`, completedAt, sets }) as never;

describe("dateKeyLocal", () => {
  it("formats a Date, a timestamp and a string as local YYYY-MM-DD", () => {
    expect(dateKeyLocal(new Date(2026, 0, 5, 9))).toBe("2026-01-05");
    expect(dateKeyLocal(new Date(2026, 11, 31, 23).getTime())).toBe("2026-12-31");
    expect(dateKeyLocal(at(2026, 2, 9))).toBe("2026-03-09");
  });

  it("returns null for empty or invalid input", () => {
    expect(dateKeyLocal(null)).toBeNull();
    expect(dateKeyLocal(undefined)).toBeNull();
    expect(dateKeyLocal("not a date")).toBeNull();
    expect(dateKeyLocal(new Date("x"))).toBeNull();
  });
});

describe("todayKeyLocal", () => {
  it("returns the key for the given instant", () => {
    expect(todayKeyLocal(NOW)).toBe("2026-06-17");
  });
});

describe("groupCompletedByDate", () => {
  it("groups completed sessions by day, newest first, and skips unfinished ones", () => {
    const early = session(at(2026, 5, 10, 8));
    const late = session(at(2026, 5, 10, 18));
    const other = session(at(2026, 5, 11));
    const open = session(null);
    const badDate = session("not a date");
    const groups = groupCompletedByDate([early, open, late, other, badDate, null as never, undefined as never]);
    expect(groups.size).toBe(2);
    expect(groups.get("2026-06-10")).toEqual([late, early]);
    expect(groups.get("2026-06-11")).toEqual([other]);
  });

  it("handles empty input", () => {
    expect(groupCompletedByDate(null).size).toBe(0);
    expect(groupCompletedByDate(undefined).size).toBe(0);
  });
});

describe("buildMonthGrid", () => {
  it("builds 42 Sunday-start cells and flags days inside the month", () => {
    // June 2026 starts on a Monday, so the grid starts on Sunday May 31.
    const cells = buildMonthGrid(2026, 5);
    expect(cells).toHaveLength(42);
    expect(cells[0].key).toBe("2026-05-31");
    expect(cells[0].inMonth).toBe(false);
    expect(cells[1].key).toBe("2026-06-01");
    expect(cells[1].inMonth).toBe(true);
    expect(cells[30].key).toBe("2026-06-30");
    expect(cells[30].inMonth).toBe(true);
    expect(cells[31].inMonth).toBe(false);
  });
});

describe("weekKeyLocal", () => {
  it("returns the Sunday that starts the week", () => {
    // 2026-06-17 is a Wednesday.
    expect(weekKeyLocal(new Date(2026, 5, 17))).toBe("2026-06-14");
    expect(weekKeyLocal(new Date(2026, 5, 14))).toBe("2026-06-14");
  });

  it("returns null for invalid input", () => {
    expect(weekKeyLocal(null)).toBeNull();
    expect(weekKeyLocal("nope")).toBeNull();
  });
});

describe("streakWeeks", () => {
  it("counts consecutive trained weeks ending this week", () => {
    const groups = groupCompletedByDate([
      session(at(2026, 5, 16)),
      session(at(2026, 5, 9)),
      session(at(2026, 5, 2)),
    ]);
    expect(streakWeeks(groups, NOW)).toBe(3);
  });

  it("falls back to last week when this week is a rest week", () => {
    const groups = groupCompletedByDate([session(at(2026, 5, 9)), session(at(2026, 5, 2))]);
    expect(streakWeeks(groups, NOW)).toBe(2);
  });

  it("returns 0 with no sessions, or a gap before this week", () => {
    expect(streakWeeks(null, NOW)).toBe(0);
    expect(streakWeeks(groupCompletedByDate([session(at(2026, 4, 1))]), NOW)).toBe(0);
    expect(streakWeeks(new Map([["not-a-date", [] as never]]) as never, NOW)).toBe(0);
    expect(streakWeeks(new Map([["2026-06-10", [] as never]]) as never, new Date(NaN))).toBe(0);
  });
});

describe("weekStats", () => {
  it("sums this week's sessions and sets and the all-time session count", () => {
    const groups = groupCompletedByDate([
      session(at(2026, 5, 15), [{ exercise_id: 1 }, { exercise_id: 2 }]),
      session(at(2026, 5, 16), [{ exercise_id: 1 }]),
      session(at(2026, 5, 2), [{ exercise_id: 1 }]),
    ]);
    // June 2 is in an earlier week, and the week of June 7 is empty, so the streak is 1.
    expect(weekStats(groups, NOW)).toEqual({ weekStreak: 1, doneThisWeek: 2, setsThisWeek: 3, totalSessions: 3 });
    expect(weekStats(null, NOW)).toEqual({ weekStreak: 0, doneThisWeek: 0, setsThisWeek: 0, totalSessions: 0 });
  });

  it("ignores sets on sessions with no sets array", () => {
    const groups = groupCompletedByDate([{ id: "no-sets", completedAt: at(2026, 5, 16) } as never]);
    expect(weekStats(groups, NOW).setsThisWeek).toBe(0);
  });
});

describe("streakDays", () => {
  it("counts consecutive trained days ending today", () => {
    const groups = groupCompletedByDate([
      session(at(2026, 5, 17)),
      session(at(2026, 5, 16)),
      session(at(2026, 5, 15)),
    ]);
    expect(streakDays(groups, NOW)).toBe(3);
  });

  it("falls back to yesterday when today is a rest day", () => {
    expect(streakDays(groupCompletedByDate([session(at(2026, 5, 16))]), NOW)).toBe(1);
  });

  it("returns 0 for no groups or a gap", () => {
    expect(streakDays(null, NOW)).toBe(0);
    expect(streakDays(groupCompletedByDate([session(at(2026, 5, 13))]), NOW)).toBe(0);
    expect(streakDays(new Map([["2026-06-10", [] as never]]) as never, new Date(NaN))).toBe(0);
  });
});

describe("workoutDayTotal", () => {
  it("counts distinct completed days", () => {
    expect(workoutDayTotal([session(at(2026, 5, 1)), session(at(2026, 5, 1, 20)), session(at(2026, 5, 2))])).toBe(2);
    expect(workoutDayTotal(null)).toBe(0);
  });
});

describe("daysSinceLastWorkout", () => {
  it("returns whole days since the latest completed session", () => {
    expect(daysSinceLastWorkout([session(at(2026, 5, 14)), session(at(2026, 5, 10))], NOW)).toBe(3);
    expect(daysSinceLastWorkout([session(at(2026, 5, 17, 1))], NOW)).toBe(0);
  });

  it("returns null when there are no usable sessions", () => {
    expect(daysSinceLastWorkout(null, NOW)).toBeNull();
    expect(daysSinceLastWorkout([session(null), session("bad")], NOW)).toBeNull();
  });
});

describe("exerciseRecordTotal", () => {
  it("counts distinct exercise ids in completed sessions only", () => {
    const total = exerciseRecordTotal([
      session(at(2026, 5, 1), [{ exercise_id: "a" }, { exercise_id: "b" }, { exercise_id: "" }]),
      session(at(2026, 5, 2), [{ exercise_id: "a" }]),
      session(null, [{ exercise_id: "c" }]),
    ]);
    expect(total).toBe(2);
    expect(exerciseRecordTotal(undefined)).toBe(0);
    expect(exerciseRecordTotal([{ id: "no-sets", completedAt: at(2026, 5, 2) } as never])).toBe(0);
  });
});

describe("streakSnapshotFromSessions", () => {
  it("returns the week streak and total workout days", () => {
    expect(
      streakSnapshotFromSessions([session(at(2026, 5, 16)), session(at(2026, 5, 9))], NOW),
    ).toEqual({ weeks: 2, totalDays: 2 });
  });
});

describe("monthStats", () => {
  it("totals one month's trained days, sessions and sets, plus the running streak", () => {
    // monthStats reads the streak from the current clock, so pin it.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const groups = groupCompletedByDate([
      session(at(2026, 5, 16), [{ exercise_id: 1 }, { exercise_id: 2 }]),
      session(at(2026, 5, 17), [{ exercise_id: 1 }]),
      session(at(2026, 4, 30), [{ exercise_id: 1 }]),
    ]);
    expect(monthStats(groups, 2026, 5)).toEqual({ trainedDays: 2, totalSessions: 2, totalSets: 3, streak: 2 });
    expect(monthStats(groups, 2025, 0)).toEqual({ trainedDays: 0, totalSessions: 0, totalSets: 0, streak: 2 });
    vi.useRealTimers();
  });

  it("counts a session with no sets array as zero sets", () => {
    const groups = groupCompletedByDate([{ id: "no-sets", completedAt: at(2026, 5, 16) } as never]);
    expect(monthStats(groups, 2026, 5).totalSets).toBe(0);
  });
});

describe("trailing30dWeightDelta", () => {
  const weigh = (daysAgo: number, weight: number | string | null, unit: string | null = "kg") => ({
    loggedAt: new Date(NOW.getTime() - daysAgo * 86400000).toISOString(),
    weight,
    unit,
  });

  it("returns last minus first weigh-in inside the window, rounded to 0.1", () => {
    expect(trailing30dWeightDelta([weigh(20, 80), weigh(2, 78.44)], "kg", NOW)).toBe(-1.6);
  });

  it("converts units when the stored unit differs from the display unit", () => {
    const delta = trailing30dWeightDelta([weigh(10, 180, "lbs"), weigh(1, 180, "lbs")], "kg", NOW);
    expect(delta).toBe(0);
    const inLbs = trailing30dWeightDelta([weigh(10, 80, "kg"), weigh(1, 90, "kg")], "lbs", NOW);
    expect(inLbs).toBe(22.0);
    const lbDisplay = trailing30dWeightDelta([weigh(10, 80, "lb"), weigh(1, 90, "lb")], "lb", NOW);
    expect(lbDisplay).toBe(10);
  });

  it("uses kg when the display unit is empty and parses string weights", () => {
    expect(trailing30dWeightDelta([weigh(10, "80"), weigh(1, "81.5")], "", NOW)).toBe(1.5);
    const noUnit = (daysAgo: number, weight: number) => ({
      loggedAt: new Date(NOW.getTime() - daysAgo * 86400000).toISOString(),
      weight,
    });
    expect(trailing30dWeightDelta([noUnit(10, 80), noUnit(1, 81)], "kg", NOW)).toBe(1);
  });

  it("ignores entries outside the window or with bad values", () => {
    const delta = trailing30dWeightDelta(
      [weigh(40, 70), weigh(5, 80), weigh(4, null), weigh(3, 0), weigh(2, "abc"), weigh(1, 82)],
      "kg",
      NOW,
    );
    expect(delta).toBe(2);
  });

  it("returns null with fewer than two usable weigh-ins", () => {
    expect(trailing30dWeightDelta([weigh(1, 80)], "kg", NOW)).toBeNull();
    expect(trailing30dWeightDelta(null, "kg", NOW)).toBeNull();
    expect(trailing30dWeightDelta([{ loggedAt: null, weight: 80 }], "kg", NOW)).toBeNull();
  });
});

describe("trailing30dProgressedCount", () => {
  const set = (exercise_id: string, weight: number | null, reps: number | null, weight_unit = "kg") => ({
    exercise_id,
    weight,
    reps,
    weight_unit,
  });
  const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86400000).toISOString();

  it("counts exercises with a heavier load, more reps, or more sets than before", () => {
    const sessions = [
      session(daysAgo(50), [set("bench", 60, 5), set("squat", 100, 5)]),
      session(daysAgo(40), [set("row", 40, 8)]),
      session(daysAgo(5), [set("bench", 70, 5), set("squat", 90, 5)]),
      session(daysAgo(3), [set("row", 40, 10)]),
      session(daysAgo(2), [set("curl", 10, 12)]),
      session(daysAgo(1), [set("press", 30, 8), set("press", 30, 8)]),
    ];
    // bench: heavier load. squat: no gain (lighter, same reps). row: more reps.
    // curl: first-time exercise. press: more sets than the previous window (0).
    expect(trailing30dProgressedCount(sessions, NOW)).toBe(4);
  });

  it("counts a bodyweight move by reps and sets alone", () => {
    const sessions = [
      session(daysAgo(40), [set("pushup", null, 10)]),
      session(daysAgo(2), [set("pushup", null, 15)]),
    ];
    expect(trailing30dProgressedCount(sessions, NOW)).toBe(1);
  });

  it("ignores future, unfinished, and id-less sets, and converts lbs", () => {
    const sessions = [
      session(daysAgo(-3), [set("future", 100, 5)]),
      session(null, [set("open", 100, 5)]),
      session(daysAgo(2), [{ weight: 50 }, set("", 50, 5), set("cable", 200, 1, "lbs")]),
      session(daysAgo(40), [set("cable", 50, 1)]),
    ];
    // cable: 200 lb (~90.7 kg) beats 50 kg before the window.
    expect(trailing30dProgressedCount(sessions, NOW)).toBe(1);
  });

  it("keeps the best prior values and skips sessions without a sets list", () => {
    const sessions = [
      session(daysAgo(70), [set("old", 60, 10)]),
      session(daysAgo(50), [set("old", 40, 3)]),
      session(daysAgo(2), [set("old", 40, 2)]),
      session(daysAgo(40), [set("gone", 50, 5)]),
      session(daysAgo(2), [set("text", 20, "6" as never), set("zero", null, 0)]),
      session(daysAgo(40), [set("text", 20, "4" as never), set("zero", null, 1), set("text", 5, null)]),
      { completedAt: daysAgo(2) } as never,
    ];
    // old: lighter and fewer reps than the best before the window, same set count.
    // gone: only older sets, so it has no window sets and is skipped.
    // text: reps "6" (text) beats "4" before the window, so it counts.
    // zero: reps 0 is not a valid rep count, so it adds nothing.
    // The session with no sets list adds nothing.
    expect(trailing30dProgressedCount(sessions, NOW)).toBe(1);
  });

  it("returns 0 with no sessions", () => {
    expect(trailing30dProgressedCount(null, NOW)).toBe(0);
  });
});
