import { afterEach, describe, expect, it, vi } from "vitest";

import { buildScheduleChoices, WEEKDAYS } from "../organisms/PlanScheduleView/scheduleModel";

import type {  WorkoutList } from "../../types/index";

const t = (key: string) => key;

const list = (id: string, name?: string) => ({ id, name, exercises: [] }) as unknown as WorkoutList;

afterEach(() => {
  vi.useRealTimers();
});

describe("buildScheduleChoices", () => {
  it("handles empty lists, blank names and missing routines in fixed and rotation options", () => {
    const empty = buildScheduleChoices({ workoutLists: [] as WorkoutList[], t });
    expect(empty.routineLabel(null)).toBe("schedule.missingRoutine");
    expect(empty.routineLabel(undefined)).toBe("schedule.missingRoutine");
    expect(empty.fixedOptions(null)).toEqual([{ value: "", label: "schedule.restDay", icon: "rest" }]);
    expect(empty.fixedOptions("")).toEqual([{ value: "", label: "schedule.restDay", icon: "rest" }]);
    expect(empty.fixedOptions("gone")[1]).toEqual({
      value: "gone",
      label: "schedule.missingRoutine",
      icon: "routine",
    });

    const lists = [list("l1", "Push"), list("l2", undefined), list("l3", "")];
    const choices = buildScheduleChoices({ workoutLists: lists, t });
    expect(choices.routineLabel(lists[0])).toBe("Push");
    expect(choices.routineLabel(lists[1])).toBe("schedule.missingRoutine");
    expect(choices.routineLabel(lists[2])).toBe("schedule.missingRoutine");
    expect(choices.fixedOptions("l1")).toHaveLength(4);
    expect(choices.fixedOptions("gone").map((o) => o.value)).toEqual(["", "gone", "l1", "l2", "l3"]);
    expect(choices.rotationOptions({ type: "rest" }).map((o) => o.value)).toEqual(["__rest", "l1", "l2", "l3"]);
    expect(choices.rotationOptions({ type: "workout", listId: "gone" }).map((o) => o.value)).toEqual([
      "__rest",
      "gone",
      "l1",
      "l2",
      "l3",
    ]);
    expect(choices.rotationOptions({ type: "workout", listId: "l1" }).map((o) => o.value)).toEqual([
      "__rest",
      "l1",
      "l2",
      "l3",
    ]);
  });

  it("labels today, tomorrow and other weekdays relative to the current day", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 12, 0, 0)); // Wednesday
    const choices = buildScheduleChoices({ workoutLists: [], t });
    expect(WEEKDAYS).toHaveLength(7);
    expect(choices.loopDayNote(3)).toBe("schedule.todayNote");
    expect(choices.loopDayNote(4)).toBe("schedule.tomorrowNote");
    expect(choices.loopDayNote(5)).toBeNull();
    expect(choices.weekStartDayNote(2)).toBeNull();
    expect(choices.weekStartDayNote(3)).toBe("schedule.todayNote");
  });
});
