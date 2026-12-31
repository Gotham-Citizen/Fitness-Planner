import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BACK_MUSCLES, canonicalMuscle, FRONT_MUSCLES, isBodyweightExercise, levelsOf, loadOf, loadOfSessions, localizedMuscleLabel, MUSCLE_LABEL, muscleBalanceWindow, muscleLabel, musclesForSide, musclesOf, rankOf, SECONDARY_WEIGHT } from "../muscleMap";
import { buildHierarchy, localizedCategory, localizedMuscleGroup, mediaUrl, searchExercises } from "../muscles";

import i18n from "../../utils/i18n";

import type { Exercise } from "../../types/exercise";
import type { SessionLike } from "../../types/workout";

vi.mock("../../components/atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
  HoldToDeleteButton: ({
    onConfirm,
    disabled,
    children,
  }: {
    onConfirm?: () => unknown;
    disabled?: boolean;
    children?: React.ReactNode;
  }) => (
    <button type="button" disabled={disabled} onClick={() => { void onConfirm?.(); }}>
      {children}
    </button>
  ),
}));

describe("muscleMap (part 1)", () => {
const bench = { id: "1", name: "Bench", target: "pectorals", category: "chest", equipment: "barbell", secondary_muscles: ["triceps"] } as Exercise;

describe("muscleMap", () => {
  it("detects bodyweight equipment", () => {
    expect(isBodyweightExercise({ equipment: "Body Weight" } as Exercise)).toBe(true);
    expect(isBodyweightExercise({ equipment: "barbell" } as Exercise)).toBe(false);
    expect(isBodyweightExercise(null)).toBe(false);
  });

  it("looks up labels and sides", () => {
    expect(muscleLabel("chest")).toBe(MUSCLE_LABEL.chest);
    expect(muscleLabel("unknown")).toBe("unknown");
    expect(localizedMuscleLabel("chest")).toBe("Chest");
    expect(musclesForSide("back")).toEqual(BACK_MUSCLES);
    expect(musclesForSide("front")).toEqual(FRONT_MUSCLES);
  });

  it("canonicalizes muscle names", () => {
    expect(canonicalMuscle("pectorals")).toBe("chest");
    expect(canonicalMuscle("Chest")).toBe("chest");
    expect(canonicalMuscle("  glutes ")).toBe("gluteal");
    expect(canonicalMuscle("")).toBeNull();
    expect(canonicalMuscle("not a muscle")).toBeNull();
  });

  it("maps exercises to muscle weights", () => {
    const weights = musclesOf(bench);
    expect(weights.chest).toBe(1);
    expect(weights.triceps).toBe(SECONDARY_WEIGHT);

    const custom = musclesOf({ id: "9", name: "Custom", category: "back" } as Exercise);
    expect(custom["upper-back"]).toBe(0.75);
    expect(custom["lower-back"]).toBe(0.25);

    expect(musclesOf(null)).toEqual({});
    expect(musclesOf({ id: "x", name: "x", category: "cardio" } as Exercise)).toEqual({});
  });

  it("computes load from items and sessions", () => {
    const byId = new Map<string | number, Exercise>([["1", bench]]);
    const load = loadOf([{ id: "1", sets: 3 }], byId);
    expect(load.chest).toBe(3);
    expect(loadOf([{ id: "1", sets: 0 }], byId)).toEqual({});
    expect(loadOf(null)).toEqual({});

    const sessions: SessionLike[] = [
      {
        completedAt: "2026-01-05T10:00:00Z",
        sets: [
          { exercise_id: "1", reps: 5 },
          { exercise_id: "1", reps: 0 },
        ],
      },
      { sets: [{ exercise_id: "1", reps: 5 }] },
    ];
    const sessionLoad = loadOfSessions(sessions, [bench]);
    expect(sessionLoad.chest).toBe(1);
    const picked = loadOfSessions(sessions, [bench], (set) => Number(set.reps) > 0);
    expect(picked.chest).toBe(1);
    expect(loadOfSessions(null, null)).toEqual({});
  });

  it("filters sessions into a balance window", () => {
    const now = Date.UTC(2026, 0, 14, 12);
    const sessions: SessionLike[] = [
      { startedAt: new Date(now - 2 * 86400000).toISOString(), completedAt: new Date(now - 2 * 86400000).toISOString() },
      { startedAt: new Date(now - 40 * 86400000).toISOString(), completedAt: new Date(now - 40 * 86400000).toISOString() },
    ];
    expect(muscleBalanceWindow(sessions, 0, now)).toHaveLength(2);
    expect(muscleBalanceWindow(sessions, 30, now)).toHaveLength(1);
    expect(muscleBalanceWindow(sessions, 7, now)).toHaveLength(1);
    expect(muscleBalanceWindow(null, 0, now)).toEqual([]);
  });

  it("computes relative and absolute levels", () => {
    const relative = levelsOf({ chest: 10, biceps: 5, abs: 0 });
    expect(relative.chest).toBe(4);
    expect(relative.biceps).toBe(2);
    expect(relative.abs).toBe(0);
    expect(levelsOf({}).chest).toBe(0);

    const thresholds = [
      { at: 0, level: 0 },
      { at: 0.5, level: 2 },
      { at: 0.8, level: 4, exclusive: true },
    ];
    const absolute = levelsOf({ chest: 0.8, biceps: 0.5 }, thresholds);
    expect(absolute.chest).toBe(2);
    expect(absolute.biceps).toBe(2);
  });

  it("ranks worked and missed muscles", () => {
    const ranked = rankOf({ chest: 5, biceps: 10 });
    expect(ranked.worked[0]).toBe("biceps");
    expect(ranked.worked[1]).toBe("chest");
    expect(ranked.missed).not.toContain("chest");
  });

  it("handles sparse muscle inputs, ties and fallbacks", () => {
    expect(musclesOf({ target: "nope", category: undefined } as never)).toEqual({});
    expect(musclesOf({ target: "nope", category: "chest", secondary_muscles: null } as never)).toEqual(expect.any(Object));
    expect(rankOf({ chest: 5, biceps: 5 }).worked[0]).toBe("chest");
    expect(loadOf([{ id: "1", sets: 2 }])).toEqual({});

    const sparse = loadOfSessions(
      [
        null as never,
        { completedAt: "2026-01-01T00:00:00Z" } as never,
        {
          completedAt: "2026-01-02T00:00:00Z",
          sets: [
            { reps: 5 } as never,
            { exerciseId: "1", reps: "4" } as never,
            { exercise_id: "1", reps: null } as never,
          ],
        } as never,
      ],
      [bench],
    );
    expect(sparse.chest).toBeGreaterThan(0);

    const windowed = muscleBalanceWindow(
      [
        { completedAt: "2026-01-10T00:00:00Z" } as never,
        { startedAt: undefined, completedAt: undefined, started_at: "2026-01-12T00:00:00Z" } as never,
        { sets: [] } as never,
      ],
      30,
      Date.UTC(2026, 0, 14, 12),
    );
    expect(windowed.length).toBeGreaterThanOrEqual(1);
  });
});
});

describe("muscleMap (part 2)", () => {
beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    media: "",
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (i18n.language !== "en") await i18n.changeLanguage("en");
});

describe("muscleMap and muscles branches", () => {
it("covers map label, pick filter, rank tie and search score tie", async () => {
    await i18n.changeLanguage("zh");
    expect(localizedMuscleLabel("chest")).toBeTypeOf("string");
    expect(localizedMuscleLabel("unknown-slug")).toBe("unknown-slug");

    const bench = { id: "1", name: "Bench", category: "chest", target: "chest", equipment: "barbell" } as never;
    expect(loadOfSessions([
      { completedAt: "2026-01-01T00:00:00Z", sets: [{ exercise_id: "1", reps: 5 }] },
    ], [bench], () => false)).toEqual({});
    expect(loadOfSessions([
      { completedAt: "2026-01-01T00:00:00Z", sets: undefined },
    ] as never, [bench])).toEqual({});
    expect(loadOf([{ id: "1", sets: 2, ex: bench }])).toBeTruthy();
    expect(loadOf([{ id: "missing", sets: 2 }], new Map())).toEqual({});
    expect(rankOf({ chest: 5, biceps: 5 })).toEqual(
      rankOf({ biceps: 5, chest: 5 }),
    );

    const exercises = [
      { id: 1, name: "Alpha", category: "chest", target: "chest", difficulty: null },
      { id: 2, name: "Beta", category: "chest", target: "chest" },
      { id: 3, name: "Gamma", category: "aaa", target: "zzz" },
      { id: 4, name: "Delta", category: "bbb", target: "zzz", difficulty: 3 },
      { id: 5, name: "Echo", category: null, target: null },
    ] as never[];
    const hierarchy = buildHierarchy(exercises, "difficulty", "en");
    expect(hierarchy.length).toBeGreaterThan(2);
    expect(searchExercises(exercises, "a", "en")).toBeTruthy();
    expect(Array.isArray(searchExercises(exercises, "zzzz", "en"))).toBe(true);
    expect(searchExercises(null as never, "a")).toEqual([]);

    vi.stubEnv("BASE_URL", "");
    expect(mediaUrl("memes/a.gif")).toContain("memes/a.gif");
    vi.unstubAllEnvs();
    expect(localizedCategory(null)).toBe("");
    expect(localizedMuscleGroup("")).toBe("");
  });
  });
});
