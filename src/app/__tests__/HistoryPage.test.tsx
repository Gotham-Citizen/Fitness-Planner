import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HistoryPage } from "../HistoryPage/HistoryPage";
import { WorkoutHistoryPage } from "../WorkoutHistoryPage/WorkoutHistoryPage";

import "../../utils/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("StreakPage, TimerAlertsPage and history pages", () => {
it("renders both history pages", () => {
    const { unmount } = render(
      <HistoryPage
        banner={null}
        pageTitle="History"
        list={{ id: "l1", name: "Push", exercises: [] } as never}
        sessions={[]}
        onBack={vi.fn()}
        onOpenSummary={vi.fn()}
        onDeleteSession={vi.fn().mockResolvedValue(undefined)}
        onClearAll={vi.fn()}
      />,
    );
    expect(document.querySelector(".app-body")).toBeInTheDocument();
    unmount();
    render(
      <WorkoutHistoryPage
        banner={null}
        list={{ id: "__all", name: "All", exercises: [] } as never}
        title="Workout History"
        sessions={[]}
        exercises={[]}
        onBack={vi.fn()}
        onOpenSummary={vi.fn()}
        onDeleteSession={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    expect(document.querySelector(".app-body")).toBeInTheDocument();
  });
  });
