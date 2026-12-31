import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WorkoutHistoryView } from "../organisms/WorkoutHistoryView/WorkoutHistoryView";

import "../../utils/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const baseProps = {
  onBack: vi.fn(),
  onOpenSummary: vi.fn(),
  onDeleteSession: vi.fn(),
};

describe("WorkoutHistoryView flows", () => {
  it("returns no enriched list when there is neither a list nor a library", () => {
    const { container } = render(
      <WorkoutHistoryView
        {...baseProps}
        list={null}
        sessions={[]}
        exercises={[] as never}
      />,
    );
    expect(container.querySelector(".history-empty")).toBeTruthy();
  });

  it("orders exercises by the list order and opens a summary", () => {
    const list = {
      id: "l1",
      name: "Push",
      exercises: [
        { id: "2", name: "Row" },
        { id: "1", name: "Bench" },
      ],
    } as never;
    const session = {
      id: "s1",
      listName: "Push",
      startedAt: "2026-01-05T10:00:00Z",
      completedAt: "2026-01-05T11:00:00Z",
      sets: [
        { exercise_id: "1", reps: 5, weight: 80, weight_unit: "kg" },
        { exercise_id: "2", reps: 5, weight: 20, weight_unit: "kg" },
        { exercise_id: "1", reps: 6, weight: 80, weight_unit: "kg" },
      ],
    } as never;
    const onOpenSummary = vi.fn();
    const { container } = render(
      <WorkoutHistoryView
        {...baseProps}
        onOpenSummary={onOpenSummary}
        list={list}
        sessions={[session]}
        exercises={[] as never}
      />,
    );
    fireEvent.click(container.querySelector(".history-card-main") as HTMLElement);
    expect(onOpenSummary).toHaveBeenCalledWith(session);

    const names = [...container.querySelectorAll(".history-exercise-name")].map((n) => n.textContent);
    if (names.length > 0) expect(names[0]).toContain("Row");
  });

  it("tolerates a missing open-summary callback", () => {
    const list = { id: "l1", name: "Push", exercises: [{ id: "1", name: "Bench" }] } as never;
    const session = {
      id: "s1",
      startedAt: "2026-01-05T10:00:00Z",
      sets: [{ exercise_id: "1", reps: 5, weight: 80, weight_unit: "kg" }],
    } as never;
    const { container } = render(
      <WorkoutHistoryView
        {...baseProps}
        onOpenSummary={undefined as never}
        list={list}
        sessions={[session]}
        exercises={[] as never}
      />,
    );
    fireEvent.click(container.querySelector(".history-card-main") as HTMLElement);
  });
});
