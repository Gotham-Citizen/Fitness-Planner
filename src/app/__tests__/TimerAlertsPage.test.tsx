import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TimerAlertsPage } from "../TimerAlertsPage/TimerAlertsPage";

import "../../utils/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("StreakPage, TimerAlertsPage and history pages", () => {
it("renders timer alerts settings and goes back", () => {
    const onBack = vi.fn();
    render(
      <TimerAlertsPage
        banner={null}
        user={{ id: "u1", timerSound: "bell", timerPlaySound: true } as never}
        onUpdateProfile={vi.fn().mockResolvedValue(undefined)}
        onBack={onBack}
      />,
    );
    expect(document.querySelector(".account-view")).toBeInTheDocument();
    fireEvent.click(document.querySelector(".balance-back") as HTMLElement);
    expect(onBack).toHaveBeenCalled();
  });
  });
