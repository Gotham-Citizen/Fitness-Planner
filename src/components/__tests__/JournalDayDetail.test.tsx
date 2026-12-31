import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { JournalDayDetail } from "../organisms/WorkoutJournalView/JournalDayDetail";

import "../../utils/i18n";

import type {  Session } from "../../types/index";

const mediaQuery = (matches: boolean) => ({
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
      if (query.includes("max-width: 900px")) return mediaQuery(small);
      if (query.includes("max-width")) return mediaQuery(false);
      return mediaQuery(true);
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

describe("WorkoutJournalView", () => {
it("renders no day detail branches and the missing-list fallback", () => {
    const { container, rerender } = render(
      <JournalDayDetail
        selectedDateKey={null}
        daySessions={[]}
        listById={new Map()}
        locale="en"
      />,
    );
    expect(container.querySelector(".journal-day-detail")).toHaveTextContent(
      "Pick a ticked date",
    );

    rerender(
      <JournalDayDetail
        selectedDateKey="2026-12-20"
        daySessions={[]}
        listById={new Map()}
        locale="en"
      />,
    );
    expect(container.querySelector(".journal-day-detail")).toHaveTextContent(/No workouts on/);

    const onOpenSession = vi.fn();
    const missingListSession = makeSession({
      id: "ghost",
      listId: "gone",
      listName: null,
      sets: [
        {
          id: "set",
          exercise_id: "1",
          set_number: 1,
          reps: 5,
          weight: null,
          weight_unit: "kg",
          rir: null,
          effort_scale: "rir",
        },
      ],
    });
    rerender(
      <JournalDayDetail
        selectedDateKey="2026-12-20"
        daySessions={[missingListSession]}
        listById={new Map()}
        locale="en"
        onOpenSession={onOpenSession}
      />,
    );
    const card = container.querySelector(".journal-session-card") as HTMLElement;
    expect(card).toHaveTextContent("Deleted workout");
    expect(card).not.toHaveTextContent("RIR");
    fireEvent.click(card);
    expect(onOpenSession).toHaveBeenCalledWith(missingListSession);

    const rated = render(
      <JournalDayDetail
        selectedDateKey="2026-12-20"
        daySessions={[makeSession()]}
        listById={new Map()}
        locale="en"
      />,
    );
    const ratedCard = rated.container.querySelector(".journal-session-card") as HTMLElement;
    expect(ratedCard).toHaveTextContent("kg");
    expect(ratedCard).toHaveTextContent("RIR");
  });
  });
