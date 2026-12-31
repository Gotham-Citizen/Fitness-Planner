import { beforeEach, describe, expect, it } from "vitest";

import type {  HierarchyCategory } from "../muscles";
import { appendViewedTarget, buildRecentRows, loadViewedTargets } from "../recent";

import type {  SessionLike } from "../../types/index";

const sessions = (value: unknown): SessionLike[] => value as SessionLike[];

const hierarchy: HierarchyCategory[] = [
  {
    name: "chest",
    label: "Chest",
    count: 1,
    targets: [
      {
        name: "pectorals",
        label: "Pectorals",
        count: 1,
        exercises: [{ id: "ex1", name: "Bench Press" }] as HierarchyCategory["targets"][number]["exercises"],
      },
    ],
  },
  {
    name: "back",
    label: "Back",
    count: 1,
    targets: [
      {
        name: "lats",
        label: "Lats",
        count: 1,
        exercises: [{ id: "ex2", name: "Pull Up" }] as HierarchyCategory["targets"][number]["exercises"],
      },
    ],
  },
];

describe("recent part 1", () => {
  describe("recent branch gaps", () => {
beforeEach(() => {
    localStorage.clear();
  });

it("accepts a non-array viewed log when appending", () => {
    const next = appendViewedTarget(null, "chest", "pectorals");
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ category: "chest", target: "pectorals" });
  });

it("handles empty inputs, malformed sessions, duplicate timestamps and invalid dates", () => {
    expect(buildRecentRows({})).toEqual({ touched: [], unexplored: [] });
    expect(buildRecentRows({ hierarchy: null, allSessions: null, viewedLog: null })).toEqual({
      touched: [],
      unexplored: [],
    });

    const sparseHierarchy = [
      { name: "chest", label: "Chest", count: 0 },
      {
        name: "back",
        label: "Back",
        count: 3,
        targets: [
          { name: "lats", label: "Lats", count: 0 },
          {
            name: "traps",
            label: "Traps",
            count: 1,
            exercises: [{ id: "ex2", name: "Row" }],
          },
          {
            name: "rear",
            label: "Rear",
            count: 1,
            exercises: [{ id: "ex3", name: "Rear Delt" }],
          },
        ],
      },
    ] as unknown as HierarchyCategory[];

    const { touched, unexplored } = buildRecentRows({
      hierarchy: sparseHierarchy,
      allSessions: [
        null,
        { completedAt: null, startedAt: "2026-01-01T00:00:00Z" },
        { completedAt: "2026-01-05T10:00:00Z", sets: [{ exerciseId: "ex2" }] },
        { completedAt: "2026-01-04T10:00:00Z", sets: [{ exerciseId: "ex2" }] },
        { completedAt: "2026-01-05T10:00:00Z", sets: null },
        {
          completedAt: "2026-01-05T10:00:00Z",
          sets: [null, {}, { exercise_id: "unknown" }],
        },
        { completedAt: "not-a-date", sets: [{ exerciseId: "ex3" }] },
      ] as never,
      viewedLog: [
        { category: "back", target: "traps", at: "2026-01-06T10:00:00Z" },
        { category: "back", target: "traps", at: "2026-01-01T10:00:00Z" },
        { category: "back", target: "missing", at: "2026-01-06T10:00:00Z" },
        { category: "back", target: "rear", at: "not-a-date" },
        { category: "back", target: "lats", at: "" },
      ],
    });

    expect(touched.map((row) => row.target)).toEqual(["traps", "rear"]);
    expect(touched[0].lastTrainedAt).toBe("2026-01-05T10:00:00Z");
    expect(touched[0].lastViewedAt).toBe("2026-01-06T10:00:00Z");
    expect(touched[1].lastTrainedAt).toBe("not-a-date");
    expect(unexplored.map((row) => row.target)).toEqual(["lats"]);
  });
  });
});

describe("recent part 2", () => {
  describe("lib coverage edges", () => {
it("covers recent sparse sessions and rows", () => {
    const recent = buildRecentRows({
      hierarchy: null,
      allSessions: sessions([null, { completedAt: "2026-01-01T10:00:00Z", sets: [{ exercise_id: "missing" }] }]),
      viewedLog: null,
    });
    expect(recent.touched).toEqual([]);
  });
  });
});

describe("recent part 3", () => {
  describe("recent", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("records viewed targets, deduplicated and newest first", () => {
    const first = appendViewedTarget([], "chest", "pectorals");
    expect(first).toHaveLength(1);
    const second = appendViewedTarget(first, "back", "lats");
    expect(second).toHaveLength(2);
    expect(second[0].target).toBe("lats");
    const repeat = appendViewedTarget(second, "chest", "pectorals");
    expect(repeat).toHaveLength(2);
    expect(repeat[0].target).toBe("pectorals");
    expect(loadViewedTargets()).toHaveLength(2);
  });

  it("ignores malformed stored data", () => {
    localStorage.setItem("recently-viewed-targets", "not-json");
    expect(loadViewedTargets()).toEqual([]);
    localStorage.setItem("recently-viewed-targets", JSON.stringify({ bad: true }));
    expect(loadViewedTargets()).toEqual([]);
  });

  it("splits trained/viewed muscles from unexplored ones", () => {
    const sessions: SessionLike[] = [
      {
        completedAt: "2026-01-05T10:00:00Z",
        sets: [{ exercise_id: "ex1", reps: 5 }],
      },
    ];
    const { touched, unexplored } = buildRecentRows({
      hierarchy,
      allSessions: sessions,
      viewedLog: [{ category: "back", target: "lats", at: "2026-01-06T10:00:00Z" }],
    });
    expect(touched).toHaveLength(2);
    expect(touched[0].target).toBe("lats");
    expect(touched[1].target).toBe("pectorals");
    expect(touched[1].lastTrainedAt).toBe("2026-01-05T10:00:00Z");
    expect(unexplored).toEqual([]);
  });

  it("returns unexplored rows sorted by label", () => {
    const { touched, unexplored } = buildRecentRows({ hierarchy });
    expect(touched).toEqual([]);
    expect(unexplored.map((r) => r.target)).toEqual(["lats", "pectorals"]);
  });
});
});
