// @vitest-environment node

import { describe, expect, it } from "vitest";

import { normalizeQuestionnaire, normalizeSchedule } from "../db";

describe("server db pure normalizers", () => {
  it("normalizes fixed and rotation schedules", () => {
    expect(normalizeSchedule(null)).toBeNull();
    expect(() => normalizeSchedule("bad")).toThrow("schedule must be an object");
    expect(() => normalizeSchedule([])).toThrow("schedule must be an object");
    expect(() => normalizeSchedule({ mode: "fixed", weekStartsOn: 7 })).toThrow("weekStartsOn");
    expect(() => normalizeSchedule({ mode: "fixed", weekStartsOn: 1.5 })).toThrow("weekStartsOn");
    expect(() => normalizeSchedule({ mode: "other", weekStartsOn: 1 })).toThrow("schedule.mode");
    expect(normalizeSchedule({ mode: "fixed", weekStartsOn: 1 })).toEqual({
      mode: "fixed",
      weekStartsOn: 1,
      fixed: {},
    });
    expect(
      normalizeSchedule({
        mode: "fixed",
        weekStartsOn: 1,
        fixed: { 1: "list-a", 2: null, 3: "", 4: "list-b", 9: "ignored" },
      }),
    ).toEqual({
      mode: "fixed",
      weekStartsOn: 1,
      fixed: { 1: "list-a", 4: "list-b" },
    });
    expect(() =>
      normalizeSchedule({ mode: "fixed", weekStartsOn: 1, fixed: { 1: 42 } }),
    ).toThrow("fixed values");

    expect(
      normalizeSchedule({
        mode: "rotation",
        weekStartsOn: 0,
        rotation: [
          { type: "workout", listId: "  list-a  " },
          { type: "rest" },
        ],
        rotationStartedAt: "2026-01-05",
      }),
    ).toEqual({
      mode: "rotation",
      weekStartsOn: 0,
      rotation: [{ type: "workout", listId: "list-a" }, { type: "rest" }],
      rotationStartedAt: "2026-01-05",
    });
    expect(() =>
      normalizeSchedule({ mode: "rotation", weekStartsOn: 0, rotation: [] }),
    ).toThrow("at least one entry");
    expect(() =>
      normalizeSchedule({ mode: "rotation", weekStartsOn: 0, rotation: Array.from({ length: 61 }, () => ({ type: "rest" })) }),
    ).toThrow("at most 60 entries");
    expect(() =>
      normalizeSchedule({ mode: "rotation", weekStartsOn: 0, rotation: [null] }),
    ).toThrow("each rotation entry");
    expect(() =>
      normalizeSchedule({ mode: "rotation", weekStartsOn: 0, rotation: [{ type: "workout" }] }),
    ).toThrow("need a listId");
    expect(() =>
      normalizeSchedule({ mode: "rotation", weekStartsOn: 0, rotation: [{ type: "run" }] }),
    ).toThrow("entry type");
    expect(() =>
      normalizeSchedule({
        mode: "rotation",
        weekStartsOn: 0,
        rotation: [{ type: "rest" }],
        rotationStartedAt: "2026/01/05",
      }),
    ).toThrow("rotationStartedAt");
    expect(() =>
      normalizeSchedule({
        mode: "rotation",
        weekStartsOn: 0,
        rotation: [{ type: "rest" }],
      }),
    ).toThrow("rotationStartedAt");
    expect(() =>
      normalizeSchedule({
        mode: "rotation",
        weekStartsOn: 0,
        rotation: [{ type: "rest" }],
        rotationStartedAt: 20260105,
      }),
    ).toThrow("rotationStartedAt");
    expect(() =>
      normalizeSchedule({
        mode: "rotation",
        weekStartsOn: 0,
        rotation: [{ type: "rest" }],
        rotationStartedAt: "2026-02-31",
      }),
    ).not.toThrow();
  });

  it("normalizes questionnaire answers with defaults and validation", () => {
    expect(normalizeQuestionnaire(null)).toBeNull();
    expect(normalizeQuestionnaire([])).toBeNull();
    expect(normalizeQuestionnaire("bad")).toBeNull();
    expect(() => normalizeQuestionnaire({})).toThrow("required");

    expect(
      normalizeQuestionnaire({
        goal: "strength",
        experience: "beginner",
        daysPerWeek: 3,
        equipment: "gym",
      }),
    ).toEqual({
      goal: "strength",
      experience: "beginner",
      scheduleMode: "fixed",
      daysPerWeek: 3,
      workoutDays: 2,
      restDays: 1,
      equipment: "gym",
      focus: ["full-body"],
    });

    expect(
      normalizeQuestionnaire({
        goal: "build",
        experience: "advanced",
        scheduleMode: "rotation",
        workoutDays: 4.4,
        restDays: 2.6,
        equipment: "dumbbell",
        focus: ["chest", "back", "chest", "unknown"],
        sessionMinutes: 60,
      }),
    ).toEqual({
      goal: "build",
      experience: "advanced",
      scheduleMode: "rotation",
      daysPerWeek: 4,
      workoutDays: 4,
      restDays: 3,
      equipment: "dumbbell",
      focus: ["chest", "back"],
      sessionMinutes: 60,
    });

    expect(
      normalizeQuestionnaire({
        goal: "slim",
        experience: "intermediate",
        daysPerWeek: 5,
        equipment: "band",
        focus: ["chest", "full-body"],
        sessionMinutes: 33,
      }),
    ).toMatchObject({ focus: ["full-body"], daysPerWeek: 5 });
    expect(
      normalizeQuestionnaire({
        goal: "slim",
        experience: "intermediate",
        daysPerWeek: 5,
        equipment: "band",
        focus: "not-array",
        workoutDays: 99,
        restDays: 0,
      }),
    ).toMatchObject({ focus: ["full-body"], workoutDays: 2, restDays: 1 });
    expect(() =>
      normalizeQuestionnaire({ goal: "bad", experience: "beginner", daysPerWeek: 3, equipment: "gym" }),
    ).toThrow("required");
    expect(() =>
      normalizeQuestionnaire({ goal: "slim", experience: "beginner", daysPerWeek: 8, equipment: "gym" }),
    ).toThrow("required");
    expect(() =>
      normalizeQuestionnaire({ goal: "slim", experience: "beginner", daysPerWeek: 3, equipment: "bad" }),
    ).toThrow("required");
    expect(() =>
      normalizeQuestionnaire({
        goal: "slim",
        experience: "beginner",
        scheduleMode: "rotation",
        workoutDays: 4,
        daysPerWeek: "bad",
        equipment: "gym",
      }),
    ).toThrow("required");
  });
});
