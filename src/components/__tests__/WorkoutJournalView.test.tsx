import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WorkoutJournalView } from "../organisms/WorkoutJournalView/WorkoutJournalView";

import "../../utils/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("WorkoutJournalView branches", () => {
it("tolerates missing lists and weigh-ins, empty selection and unknown selected dates", () => {
    const onSelectDate = vi.fn();
    const props = {
      sessions: [],
      workoutLists: [] as never,
      exercises: [],
      filterListId: null,
      onFilterChange: vi.fn(),
      selectedDateKey: null as string | null,
      onSelectDate,
      loading: false,
      weighIns: null,
    };
    const { container, rerender } = render(
      <WorkoutJournalView {...(props as Parameters<typeof WorkoutJournalView>[0])} />,
    );
    expect(container.querySelector(".journal-view")).toBeInTheDocument();

    rerender(
      <WorkoutJournalView
        {...(props as Parameters<typeof WorkoutJournalView>[0])}
        workoutLists={null as never}
        selectedDateKey="no-such-day"
      />,
    );
    expect(container.querySelector(".journal-view")).toBeInTheDocument();
  });
  });
