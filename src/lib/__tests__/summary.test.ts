import { describe, expect, it, vi } from "vitest";

import { comparisonFor, formatDuration, summarizeSession } from "../summary";

import type { Exercise, SessionLike } from "../../types/index"

describe("summary (part 1)", () => {
const session: SessionLike = {
  startedAt: "2026-01-05T10:00:00Z",
  completedAt: "2026-01-05T10:30:00Z",
  sets: [
    { exercise_id: "1", reps: 10, weight: 100, weight_unit: "kg" },
    { exercise_id: "1", reps: 5, weight: 100, weight_unit: "kg" },
    { reps: 10, weight: 50, weight_unit: "kg" },
  ],
};

const list = {
  exercises: [{ id: "1", name: "Bench Press" }] as unknown as Exercise[],
};

describe("summary", () => {
  it("formats durations in English and Chinese", () => {
    expect(formatDuration(-1)).toBe("—");
    expect(formatDuration(Number.NaN)).toBe("—");
    expect(formatDuration(45000)).toBe("45s");
    expect(formatDuration(125000)).toBe("2m 05s");
    expect(formatDuration(3725000)).toBe("1h 02m");
    expect(formatDuration(45000, "zh")).toBe("45秒");
    expect(formatDuration(125000, "zh")).toBe("2分 05秒");
    expect(formatDuration(3725000, "zh")).toBe("1小时 02分");
  });

  it("picks a comparison rung for volume", () => {
    expect(comparisonFor(0)).toBeNull();
    expect(comparisonFor(Number.NaN)).toBeNull();
    expect(comparisonFor(10)?.times).toBe(0);
    expect(comparisonFor(120)?.slug).toBe("giant-panda");
    expect(comparisonFor(16000)?.slug).toBe("school-bus");
    expect(comparisonFor(16000)?.times).toBe(2);
    expect(comparisonFor(120, "lbs")?.slug).toBe("washing-machine");
  });

  it("falls back to built-in labels when translated labels are wrong length", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = comparisonFor(120, "kg", ["only one"]);
    expect(result?.label).toBe("a giant panda (120 kg)");
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("summarizes a session's sets per exercise", () => {
    const summary = summarizeSession(session, list, null);
    expect(summary.exerciseCount).toBe(1);
    expect(summary.setCount).toBe(3);
    expect(summary.totalVolumeKg).toBe(1500);
    expect(summary.totalVolumeLbs).toBeGreaterThan(3000);
    expect(summary.durationMs).toBe(30 * 60 * 1000);

    const bench = summary.perExercise.find((e) => e.exerciseId === "1");
    expect(bench).toMatchObject({
      name: "Bench Press",
      setCount: 2,
      totalReps: 15,
      volumeKg: 1500,
      maxKg: 100,
    });
    const unknown = summarizeSession(session, null).perExercise[0];
    expect(unknown.name).toBe("Unknown exercise");
  });

  it("returns an empty summary for a missing session", () => {
    const summary = summarizeSession(null, null);
    expect(summary.setCount).toBe(0);
    expect(summary.exerciseCount).toBe(0);
    expect(summary.durationMs).toBeNaN();
  });
});
});

describe("summary (part 2)", () => {
describe("lib coverage edges", () => {
it("covers summary labels and pounds conversion", () => {
    const list = { exercises: [{ id: "1", name: "Bench" }] as unknown as Exercise[] };
    const summary = summarizeSession(
      {
        completedAt: "2026-01-05T10:00:00Z",
        startedAt: "2026-01-05T09:00:00Z",
        sets: [{ exercise_id: "1", weight: 100, weight_unit: "lbs", reps: 5 }],
      } as unknown as SessionLike,
      list,
      { kg: new Array(14).fill("kg label") },
    );
    expect(summary.perExercise[0].maxLbs).toBeGreaterThan(0);

    const labels = new Array(14).fill("label") as unknown[];
    labels[0] = undefined;
    expect(comparisonFor(30, "kg", labels)?.label).toBe("a toilet (30 kg)");
    expect(comparisonFor(1000, "lbs", {})).not.toBeNull();
  });
  });
});
