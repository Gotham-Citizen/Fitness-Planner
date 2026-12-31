import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WorkoutSummaryView } from "../organisms/WorkoutSummaryView/WorkoutSummaryView";

import i18n from "../../utils/i18n";

import type { Session } from "../../types/workout";

vi.mock("../atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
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

const makeSession = (overrides: Partial<Session> = {}): Session => ({
  id: "s1",
  listId: "l1",
  listName: "Push day",
  startedAt: "2026-12-20T10:00:00.000Z",
  completedAt: "2026-12-20T11:00:00.000Z",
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
  ],
  ...overrides,
} as never);

describe("WorkoutSummaryView branches", () => {
const listExercise = (overrides: Record<string, unknown> = {}) => ({
    id: "1",
    name: "Bench Press",
    category: "chest",
    target: "chest",
    equipment: "barbell",
    restSecs: 90,
    restEnabled: true,
    rirEnabled: true,
    prescribedSets: 3,
    prescribedReps: "6-8",
    ...overrides,
  }) as never;

const list = (exercises = [listExercise()]) => ({ id: "l1", name: "Push day", exercises }) as never;

it("covers missing sets, long sessions, bad duration, list null and reps fallbacks", () => {
    const tiny = render(
      <WorkoutSummaryView
        list={{ id: "l1", name: null, exercises: undefined } as never}
        session={makeSession({ sets: undefined as never })}
        mode="history"
        previousSessions={[]}
        gender={null}
      />,
    );
    expect(tiny.container.querySelector(".summary-view")).toBeInTheDocument();
    tiny.unmount();

    const badTime = render(
      <WorkoutSummaryView
        list={list()}
        session={makeSession({
          startedAt: "bad",
          completedAt: "bad",
          sets: [
            { id: "a", exercise_id: "999", set_number: 1, reps: null, weight: 50, weight_unit: "kg", rir: null, effort_scale: "rir" },
            { id: "b", exercise_id: "1", set_number: 1, reps: undefined as never, weight: 0, weight_unit: "kg", rir: null, effort_scale: "rir" },
          ],
        })}
        previousSessions={[]}
        gender={null}
      />,
    );
    expect(badTime.container.querySelector(".summary-view")).toBeInTheDocument();
    badTime.unmount();

    const sets = Array.from({ length: 20 }, (_, i) => ({
      id: `s${i}`,
      exercise_id: "1",
      set_number: i + 1,
      reps: 10,
      weight: 100,
      weight_unit: "kg",
      rir: null,
      effort_scale: "rir",
    }));
    const huge = render(
      <WorkoutSummaryView
        list={list()}
        session={makeSession({
          startedAt: "2026-12-20T00:00:00.000Z",
          completedAt: "2026-12-20T08:00:00.000Z",
          bodyweight: 100,
          sets: sets as never,
        })}
        previousSessions={[]}
        gender={null}
      />,
    );
    expect(huge.container.querySelector(".summary-fun")).toBeInTheDocument();
    expect(huge.container.querySelector(".summary-fun-kcal")).toBeInTheDocument();
    expect(huge.container.textContent).toContain("×");
    huge.unmount();

    const small = render(
      <WorkoutSummaryView
        list={list()}
        session={makeSession({
          startedAt: "2026-12-20T10:00:00.000Z",
          completedAt: "2026-12-20T10:10:00.000Z",
          bodyweight: 70,
          removedEmptySets: 2,
          sets: [
            { id: "a", exercise_id: "1", set_number: 1, reps: 10, weight: "20" as never, weight_unit: "lbs", rir: null, effort_scale: "rir" },
            { id: "b", exercise_id: "1", set_number: 2, reps: 5, weight: null, weight_unit: "lbs", rir: null, effort_scale: "rir" },
          ],
        })}
        previousSessions={[]}
        gender="female"
        weightUnit="lbs"
      />,
    );
    expect(small.container.querySelector(".summary-removed-note")).toBeInTheDocument();
    expect(small.container.textContent).toContain("lbs");
    expect(small.container.querySelector(".summary-fun-kcal .summary-fun-text")?.textContent).not.toContain("×");
    expect(small.container.querySelector(".rank-flip-row button")).toBeInTheDocument();
    small.unmount();
  });
  });
