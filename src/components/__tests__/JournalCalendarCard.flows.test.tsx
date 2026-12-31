import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { JournalCalendarCard } from "../organisms/WorkoutJournalView/JournalCalendarCard";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    media: "",
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("JournalCalendarCard flows", () => {
  it("lists workout lists in the filter and selects a day with sessions", () => {
    const onSelectDate = vi.fn();
    const { container } = render(
      <JournalCalendarCard
        monthLabel="December 2026"
        weekdays={["Sun"]}
        cells={[{ date: new Date(2026, 11, 1), key: "2026-12-01", inMonth: true }] as never}
        groups={new Map([["2026-12-01", [{ id: "s1" }]]]) as never}
        loading={false}
        todayKey={null}
        selectedDateKey={null}
        filterListId="all"
        onFilterChange={vi.fn()}
        workoutLists={[{ id: "l1", name: "Push" }] as never}
        onPrevMonth={vi.fn()}
        onNextMonth={vi.fn()}
        onSelectDate={onSelectDate}
        locale="en"
      />,
    );
    fireEvent.click(container.querySelector(".journal-day") as HTMLElement);
    expect(onSelectDate).toHaveBeenCalledWith("2026-12-01");
    fireEvent.click(container.querySelector(".journal-filter .routine-select-trigger") as HTMLElement);
    expect(document.body.textContent).toContain("Push");
  });
});
