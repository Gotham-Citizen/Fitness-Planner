import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WorkoutSummaryView } from "../organisms/WorkoutSummaryView/WorkoutSummaryView";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("WorkoutSummaryView flows", () => {
  it("switches the standards preview to the other gender and resets it", () => {
    const { container } = render(
      <WorkoutSummaryView
        list={{ id: "l1", name: "Push day", exercises: [{ id: "1", name: "Bench" }] } as never}
        session={{
          id: "s1",
          startedAt: "2026-12-20T00:00:00.000Z",
          completedAt: "2026-12-20T01:00:00.000Z",
          sets: [{ id: "a", exercise_id: "1", set_number: 1, reps: 10, weight: 100, weight_unit: "kg", rir: null, effort_scale: "rir" }],
        } as never}
        previousSessions={[]}
        gender="male"
      />,
    );
    const row = container.querySelector(".rank-flip-row") as HTMLElement;
    const button = row.querySelector("button") as HTMLButtonElement;
    const firstLabel = button.textContent;
    fireEvent.click(button);
    const resetButton = container.querySelector(".rank-flip-row button") as HTMLButtonElement;
    expect(resetButton.textContent).not.toBe(firstLabel);
    fireEvent.click(resetButton);
    expect(container.querySelector(".rank-flip-row button")?.textContent).toBe(firstLabel);
  });
});
