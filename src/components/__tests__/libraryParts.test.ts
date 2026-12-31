import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildPartCards, lastTrainedByPart, sortLibraryExercises } from "../organisms/ExerciseLibrary/libraryParts";

import "../../utils/i18n";

import type {  Exercise } from "../../types/index";

const mediaQuery = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

const mediaQuery_15 = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const exercise: Exercise = {
  id: 1,
  name: "Bench Press",
  category: "chest",
  target: "pectorals",
  equipment: "barbell",
  difficulty: 2,
  image: "/media/chest.png",
};

describe("libraryParts part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("final simple branch coverage", () => {
it("keeps the latest training date when older rows follow newer ones", () => {
    const map = lastTrainedByPart([
      { category: "chest", target: "a", lastTrainedAt: "2026-12-21T10:00:00.000Z" },
      { category: "chest", target: "b", lastTrainedAt: "2026-12-20T10:00:00.000Z" },
      { category: "back", target: "c", lastTrainedAt: "2026-12-18T10:00:00.000Z" },
      { category: "back", target: "d", lastTrainedAt: "2026-12-19T10:00:00.000Z" },
    ] as never);
    expect(map.get("chest")).toBe("2026-12-21T10:00:00.000Z");
    expect(map.get("back")).toBe("2026-12-19T10:00:00.000Z");
  });
  });
});

describe("libraryParts part 2", () => {
  afterEach(() => {
  vi.restoreAllMocks();
});

  describe("remaining library model gaps", () => {
it("lastTrainedByPart keeps the newest date per part and skips older rows", () => {
    const rows = [
      { category: "chest", lastTrainedAt: "2026-01-01T00:00:00Z" },
      { category: "chest", lastTrainedAt: "2026-03-01T00:00:00Z" },
      { category: "chest", lastTrainedAt: "2025-01-01T00:00:00Z" },
      { category: "back", lastTrainedAt: null },
    ];
    const map = lastTrainedByPart(rows as never);
    expect(map.get("chest")).toBe("2026-03-01T00:00:00Z");
    expect(map.has("back")).toBe(false);
  });
  });
});

describe("libraryParts part 3", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery_15(true)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("libraryParts", () => {
const items = [
    { ...exercise, id: 1, name: "Squat", difficulty: 2 },
    { ...exercise, id: 2, name: "3/4 sit-up", difficulty: undefined },
    { ...exercise, id: 3, name: "Bench Press", difficulty: 2 },
    { ...exercise, id: 4, name: "Push Up", difficulty: 1 },
  ];

it("sorts by name or difficulty", () => {
    expect(
      sortLibraryExercises(items, { sortByAlpha: false, sortByDifficulty: false, lang: "en" }),
    ).toBe(items);
    expect(
      sortLibraryExercises(items, { sortByAlpha: true, sortByDifficulty: false, lang: "en" }).map(
        (item) => item.name,
      ),
    ).toEqual(["Bench Press", "Push Up", "Squat", "3/4 sit-up"]);
    expect(
      sortLibraryExercises(items, { sortByAlpha: true, sortByDifficulty: true, lang: "en" }).map(
        (item) => item.id,
      ),
    ).toEqual([4, 2, 3, 1]);
  });

it("builds part cards and picks the latest training date per part", () => {
    expect(buildPartCards(null)).toEqual([]);
    expect(
      buildPartCards([
        {
          name: "chest",
          label: "Chest",
          count: 2,
          targets: [
            {
              name: "pectorals",
              label: "Pectorals",
              count: 2,
              exercises: [exercise],
            },
          ],
        },
        { name: "back", label: "Back", count: 0, targets: [] },
      ]),
    ).toEqual([
      { name: "chest", label: "Chest", count: 2, image: "/media/chest.png" },
      { name: "back", label: "Back", count: 0, image: null },
    ]);

    expect(lastTrainedByPart(null).size).toBe(0);
    const map = lastTrainedByPart([
      {
        category: "chest",
        target: "pectorals",
        label: "Pectorals",
        categoryLabel: "Chest",
        lastTrainedAt: "2026-12-20T10:00:00.000Z",
        lastViewedAt: null,
      },
      {
        category: "chest",
        target: "serratus",
        label: "Serratus",
        categoryLabel: "Chest",
        lastTrainedAt: "2026-12-21T10:00:00.000Z",
        lastViewedAt: null,
      },
      {
        category: "back",
        target: "lats",
        label: "Lats",
        categoryLabel: "Back",
        lastTrainedAt: null,
        lastViewedAt: null,
      },
    ]);
    expect(map.get("chest")).toBe("2026-12-21T10:00:00.000Z");
    expect(map.has("back")).toBe(false);
  });
  });
});
