import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StreakPage } from "../StreakPage/StreakPage";

import "../../utils/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("StreakPage, TimerAlertsPage and history pages", () => {
it("renders streak modes and calls done", () => {
    const onDone = vi.fn();
    const { rerender } = render(<StreakPage weeks={4} totalDays={12} mode="view" onDone={onDone} />);
    fireEvent.click(document.querySelector(".streak-back") as HTMLElement);
    expect(onDone).toHaveBeenCalled();
    rerender(<StreakPage weeks={10} totalDays={30} mode="finish" onDone={onDone} />);
    expect(document.querySelector(".streak-done")).toBeInTheDocument();
  });
  });
