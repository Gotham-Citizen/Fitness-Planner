import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { JournalCalendarCard } from "../organisms/WorkoutJournalView/JournalCalendarCard";

import "../../utils/i18n";

const mediaQuery = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const mediaQuery_13 = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));





describe("JournalCalendarCard part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery));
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
it("renders calendar cells without a key as disabled other-month cells", () => {
    const { container } = render(
      <JournalCalendarCard
        monthLabel="December 2026"
        weekdays={["Sun"]}
        cells={[
          { date: new Date(2026, 10, 30), key: undefined, inMonth: false },
          { date: new Date(2026, 11, 1), key: "2026-12-01", inMonth: true },
        ] as never}
        groups={new Map()}
        loading={false}
        todayKey={null}
        selectedDateKey={null}
        filterListId={null}
        workoutLists={[]}
        onPrevMonth={vi.fn()}
        onNextMonth={vi.fn()}
        locale="en"
      />,
    );
    const cells = container.querySelectorAll(".journal-day");
    expect(cells[0]).toBeDisabled();
    expect(cells[0]).toHaveClass("is-other-month");
  });

it("shows the calendar loading row while loading", () => {
    const { container } = render(
      <JournalCalendarCard
        monthLabel="December 2026"
        weekdays={["Sun"]}
        cells={[]}
        groups={new Map()}
        loading
        todayKey={null}
        selectedDateKey={null}
        filterListId={null}
        onPrevMonth={vi.fn()}
        onNextMonth={vi.fn()}
        locale="en"
      />,
    );
    expect(container.querySelector(".journal-loading")).toBeInTheDocument();
  });
  });
});

describe("JournalCalendarCard part 2", () => {
  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining organism gaps", () => {
it("renders JournalCalendarCard cells without a key", () => {
    const { container } = render(
      <JournalCalendarCard
        monthLabel="January 2026"
        weekdays={["Sun", "Mon"]}
        cells={[{ date: new Date(2026, 0, 1), key: null, inMonth: false } as never]}
        groups={new Map()}
        loading={false}
        todayKey="2026-01-01"
        selectedDateKey={null}
        filterListId="all"
        onFilterChange={vi.fn()}
        workoutLists={[]}
        onPrevMonth={vi.fn()}
        onNextMonth={vi.fn()}
        locale="en"
      />,
    );
    expect(container.querySelectorAll(".journal-grid button")).toHaveLength(1);
  });
  });
});

describe("JournalCalendarCard part 3", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery_13());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("final simple branch coverage", () => {
it("renders calendar cells without a key", () => {
    const { container } = render(
      <JournalCalendarCard
        monthLabel="December 2026"
        weekdays={["Sun"]}
        cells={[{ date: new Date(2026, 11, 21), inMonth: true } as never]}
        groups={new Map()}
        loading={false}
        todayKey={null}
        selectedDateKey={null}
        filterListId={null}
        onPrevMonth={vi.fn()}
        onNextMonth={vi.fn()}
        locale="en"
      />,
    );
    expect(container.querySelectorAll(".journal-day")).toHaveLength(1);
    expect(container.querySelector(".journal-day")).toBeDisabled();
  });
  });
});
