import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SummaryExerciseCard } from "../organisms/WorkoutSummaryView/SummaryExerciseCard";

import "../../utils/i18n";

import type {  Session } from "../../types/index";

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

const mediaQuery_13 = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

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

const stubMatchMedia = ({ small = false }: { small?: boolean } = {}) => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => {
      if (query.includes("max-width: 900px")) return mediaQuery_15(small);
      if (query.includes("max-width")) return mediaQuery_15(false);
      return mediaQuery_15(true);
    }),
  );
};

const makeSession = (overrides: Partial<Session> = {}): Session => ({
  id: "s1",
  listId: "l1",
  listName: "Push day",
  startedAt: "2026-12-20T10:00:00.000Z",
  completedAt: "2026-12-20T11:00:00.000Z",
  bodyweight: 70,
  bodyweightUnit: "kg",
  removedEmptySets: 2,
  sets: [
    {
      id: "set1",
      exercise_id: "1",
      set_number: 1,
      reps: 10,
      weight: 100,
      weight_unit: "kg",
      rir: 2,
      effort_scale: "rir",
    },
    {
      id: "set2",
      exercise_id: "1",
      set_number: 2,
      reps: 5,
      weight: 120,
      weight_unit: "kg",
      rir: null,
      effort_scale: "rir",
    },
    {
      id: "set3",
      exercise_id: "1",
      set_number: 3,
      reps: 5,
      weight: 0,
      weight_unit: "kg",
      rir: null,
      effort_scale: "rir",
    },
  ],
  ...overrides,
});

describe("SummaryExerciseCard part 1", () => {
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
it("shows the previous best on a specified-gender SummaryExerciseCard", () => {
    const ex = {
      exerciseId: 1,
      name: "Bench Press",
      sets: [{ reps: 5, weight: 100, weight_unit: "kg" }],
      setCount: 1,
      totalReps: 5,
      volumeKg: 500,
      volumeLbs: 1102,
      maxKg: 120,
      maxLbs: 264.6,
    };
    const { container } = render(
      <SummaryExerciseCard
        ex={ex as never}
        meta={{ name: "Bench Press", nameZh: null, nameEs: null } as never}
        prevMax={130}
        inLbs={false}
        unit="kg"
        lang="en"
        specified
        displayGender="male"
        formatSetTag={(set, i) => `${i}:${set.reps}`}
        showEffort={false}
      />,
    );
    expect(container.querySelector(".rank-prev-best")).toBeInTheDocument();
  });
  });
});

describe("SummaryExerciseCard part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery_13));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("coverage remaining targets", () => {
it("renders SummaryExerciseCard without a previous best", () => {
    const ex = {
      exerciseId: 1,
      name: "Bench Press",
      sets: [],
      setCount: 1,
      totalReps: 5,
      volumeKg: 600,
      volumeLbs: 1323,
      maxKg: 120,
      maxLbs: 264.6,
    };
    const { container } = render(
      <SummaryExerciseCard
        ex={ex as never}
        meta={{ name: "Bench Press", nameZh: null, nameEs: null } as never}
        inLbs={false}
        unit="kg"
        lang="en"
        specified
        displayGender="male"
        formatSetTag={(set, i) => `${i}:${set.reps}`}
        showEffort={false}
      />,
    );
    expect(container.querySelector(".rank-prev-best")).toBeNull();
  });
  });
});

describe("SummaryExerciseCard part 3", () => {
  beforeEach(() => {
  stubMatchMedia();
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("WorkoutSummary helpers", () => {
it("renders a SummaryExerciseCard with new best, rank up and unspecified standards", () => {
    const ex = {
      exerciseId: 1,
      name: "Bench Press",
      sets: makeSession().sets,
      setCount: 3,
      totalReps: 20,
      volumeKg: 1600,
      volumeLbs: 3527,
      maxKg: 120,
      maxLbs: 264.6,
    };
    const meta = { name: "Bench Press", nameZh: null, nameEs: null };
    const base = {
      ex: ex as never,
      meta: meta as never,
      inLbs: false,
      unit: "kg",
      lang: "en",
      formatSetTag: (set: { reps?: number | string | null }, i: number) => `${i}:${set.reps}`,
    };
    const { container, rerender } = render(
      <SummaryExerciseCard {...base} specified={false} displayGender={null} showEffort />,
    );
    expect(container.querySelectorAll(".rank-dual").length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll(".history-set-tag")).toHaveLength(3);

    rerender(
      <SummaryExerciseCard
        {...base}
        prevMax={90}
        specified
        displayGender="male"
        showEffort={false}
      />,
    );
    expect(container.querySelector(".rank-up")).toBeInTheDocument();

    rerender(
      <SummaryExerciseCard
        {...base}
        prevMax={112}
        specified
        displayGender="female"
        showEffort={false}
      />,
    );
    expect(container.querySelector(".rank-new-best")).toBeInTheDocument();
    expect(container.querySelector(".rank-flip-row")).toBeNull();
  });

it("renders the max in pounds, an empty max and an unranked specified card", () => {
    const base = {
      ex: {
        exerciseId: 1,
        name: "Bench Press",
        sets: [],
        setCount: 1,
        totalReps: 0,
        volumeKg: 0,
        volumeLbs: 0,
        maxKg: 120,
        maxLbs: 264.6,
      } as never,
      meta: { name: "Bench Press", nameZh: null, nameEs: null } as never,
      inLbs: false,
      unit: "kg",
      lang: "en",
      formatSetTag: () => "",
      showEffort: false,
    };
    const { container, rerender } = render(
      <SummaryExerciseCard {...base} specified={false} displayGender={null} prevMax={100} inLbs unit="lbs" />,
    );
    expect(container.querySelector(".summary-exercise-meta")?.textContent).toContain("264.6");
    expect(container.querySelector(".rank-prev-best")).toBeInTheDocument();

    rerender(
      <SummaryExerciseCard
        {...base}
        ex={{ ...(base.ex as object), maxKg: null, maxLbs: null } as never}
        specified
        displayGender="male"
      />,
    );
    expect(container.querySelector(".summary-exercise-meta")?.textContent).not.toContain("max");
    expect(container.querySelector(".rank-row")).toBeNull();
  });
  });
});
