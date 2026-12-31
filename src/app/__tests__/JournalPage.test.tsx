import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { JournalPage } from "../JournalPage/JournalPage";

import "../../utils/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("JournalPage", () => {
it("shows journal and stat cards", () => {
    render(
      <JournalPage
        banner={null}
        sessions={[]}
        exerciseTotal={0}
        workoutLists={[]}
        exercises={[]}
        filterListId="all"
        onFilterChange={vi.fn()}
        selectedDateKey={null}
        onSelectDate={vi.fn()}
        onOpenSession={vi.fn()}
        onOpenHistory={vi.fn()}
        onOpenPersonalRecords={vi.fn()}
        onOpenStreak={vi.fn()}
        loading={false}
        weighIns={[]}
        weightUnit="kg"
        user={{ id: "u1", bodyweightUnit: "kg" } as never}
        weighInsLoading={false}
        savingWeighIn={false}
        effortScale="rir"
        onLogWeighIn={vi.fn().mockResolvedValue(undefined)}
        onDeleteWeighIn={vi.fn().mockResolvedValue(undefined)}
        onSetGoal={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    expect(document.querySelector(".journal-cards")).toBeInTheDocument();
    expect(document.querySelector(".metric-card")).toBeInTheDocument();
  });
  });
