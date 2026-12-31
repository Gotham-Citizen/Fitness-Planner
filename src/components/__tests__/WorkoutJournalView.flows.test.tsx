import { fireEvent, render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WorkoutJournalView } from "../organisms/WorkoutJournalView/WorkoutJournalView";

import "../../utils/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type JournalProps = ComponentProps<typeof WorkoutJournalView>;
const asProps = (value: Record<string, unknown>) => value as unknown as JournalProps;

const makeProps = () => ({
  sessions: [],
  workoutLists: [{ id: "l1", name: "Push", exercises: [] }] as never,
  exercises: [],
  filterListId: null,
  onFilterChange: vi.fn(),
  selectedDateKey: "2026-01-15" as string | null,
  onSelectDate: vi.fn(),
  onOpenStreak: vi.fn(),
  onOpenHistory: vi.fn(),
  loading: false,
  weighIns: null as never,
});

describe("WorkoutJournalView flows", () => {
  it("moves between months and jumps to today", () => {
    const props = makeProps();
    const { container } = render(<WorkoutJournalView {...asProps(props)} />);
    const label = () => container.querySelector(".journal-month-label")?.textContent;
    const before = label();
    const arrows = [...container.querySelectorAll<HTMLButtonElement>(".journal-cal-arrow")];
    fireEvent.click(arrows[0]);
    expect(label()).not.toBe(before);
    fireEvent.click(arrows[1]);
    expect(label()).toBe(before);

    fireEvent.click(arrows[0]);
    fireEvent.click(container.querySelector(".journal-today-button") as HTMLButtonElement);
    expect(label()).toBe(before);
    expect(props.onSelectDate).toHaveBeenCalled();
  });

  it("opens the streak and history pages", () => {
    const props = makeProps();
    const { container } = render(<WorkoutJournalView {...asProps(props)} />);
    fireEvent.click(container.querySelector(".journal-streak-card button") as HTMLButtonElement);
    expect(props.onOpenStreak).toHaveBeenCalled();
    fireEvent.click(container.querySelector(".journal-history-card button") as HTMLButtonElement);
    expect(props.onOpenHistory).toHaveBeenCalled();
  });

  it("tolerates missing callbacks", () => {
    const props = makeProps();
    const { container } = render(
      <WorkoutJournalView
        {...asProps({ ...props, onSelectDate: undefined, onOpenStreak: undefined, onOpenHistory: undefined })}
      />,
    );
    fireEvent.click(container.querySelector(".journal-today-button") as HTMLButtonElement);
    fireEvent.click(container.querySelector(".journal-streak-card button") as HTMLButtonElement);
    fireEvent.click(container.querySelector(".journal-history-card button") as HTMLButtonElement);
    expect(container.querySelector(".journal-view")).toBeTruthy();
  });
});
