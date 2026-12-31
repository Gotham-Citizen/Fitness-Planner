import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PersonalRecordsPage } from "../PersonalRecordsPage/PersonalRecordsPage";

import "../../utils/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PersonalRecordsPage", () => {
it("shows the empty state and goes back", () => {
    const onBack = vi.fn();
    render(<PersonalRecordsPage sessions={[]} exercises={[]} gender="male" onOpenSession={vi.fn()} onBack={onBack} />);
    expect(document.querySelector(".workout-list-empty")).toBeInTheDocument();
    fireEvent.click(document.querySelector(".journal-pr-page-header button") as HTMLElement);
    expect(onBack).toHaveBeenCalled();
  });

it("lists records and opens the session", () => {
    const session = {
      id: "s1",
      listName: "Push",
      completedAt: "2026-01-05T10:00:00Z",
      sets: [{ exercise_id: "0025", reps: 5, weight: 80, weight_unit: "kg" }],
    };
    const onOpenSession = vi.fn();
    render(
      <PersonalRecordsPage
        sessions={[session as never]}
        exercises={[{ id: "0025", name: "Bench Press" } as never]}
        gender="male"
        weightUnit="lbs"
        onOpenSession={onOpenSession}
        onBack={vi.fn()}
      />,
    );
    expect(document.querySelector(".journal-pr-row")).toBeInTheDocument();
    fireEvent.click(document.querySelector(".journal-pr-row button") as HTMLElement);
    expect(onOpenSession).toHaveBeenCalledWith(expect.objectContaining({ id: "s1" }));
  });

it("shows kg records, custom exercises, blank workout names and null sessions", () => {
    const sessions = [
      { id: "s1", sets: [{ exercise_id: "custom1", reps: 1, weight: 100, weight_unit: "kg" }] },
      { id: "s2", listName: "   ", sets: [{ exercise_id: "0025", reps: 1, weight: 500, weight_unit: "kg" }] },
    ];
    const onOpenSession = vi.fn();
    render(
      <PersonalRecordsPage
        sessions={sessions as never}
        exercises={[{ id: "25", name: "Bench Press", category: "chest" } as never]}
        gender="female"
        onOpenSession={onOpenSession}
        onBack={vi.fn()}
      />,
    );
    expect(document.querySelectorAll(".journal-pr-row")).toHaveLength(2);
    // The custom exercise has no catalog meta row, so its name falls back.
    expect(document.body.textContent).toContain("Exercise #custom1");
    // Blank workout names are trimmed away and the title carries the name only.
    expect(document.querySelectorAll(".journal-pr-workout")).toHaveLength(0);
    // A very heavy lift has no next rank target.
    expect(document.querySelectorAll(".journal-pr-progress")).toHaveLength(0);
    const buttons = document.querySelectorAll(".journal-pr-row button");
    expect(buttons.length).toBeGreaterThan(0);
    fireEvent.click(buttons[0] as HTMLElement);
    expect(onOpenSession).toHaveBeenCalledWith(expect.objectContaining({ id: expect.any(String) }));

    // Missing sessions and exercises arrays are treated as empty.
    const empty = render(
      <PersonalRecordsPage
        sessions={null as never}
        exercises={null as never}
        gender={null}
        weightUnit="lbs"
        onOpenSession={vi.fn()}
        onBack={vi.fn()}
      />,
    );
    expect(empty.container.querySelector(".workout-list-empty")).toBeInTheDocument();
  });

it("renders a record whose session has no id without a session button", () => {
    const sessions = [
      { sets: [{ exercise_id: "custom9", reps: 1, weight: 10, weight_unit: "kg" }] },
    ];
    render(
      <PersonalRecordsPage
        sessions={sessions as never}
        exercises={[]}
        gender={null}
        onOpenSession={vi.fn()}
        onBack={vi.fn()}
      />,
    );
    expect(document.querySelectorAll(".journal-pr-row")).toHaveLength(1);
    expect(document.querySelectorAll(".journal-pr-row button")).toHaveLength(0);
    expect(document.body.textContent).toContain("Exercise #custom9");
  });
  });
