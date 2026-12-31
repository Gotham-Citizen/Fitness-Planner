import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { JournalTiles } from "../organisms/WorkoutJournalView/JournalTiles";

import "../../utils/i18n";

const base = { setsCount: 1, doneCount: 2, progressedCount: 3, weightUnit: "kg" };

describe("JournalTiles", () => {
  it("shows the weight delta with and without a plus sign", () => {
    const { container, rerender } = render(
      <JournalTiles {...base} delta30={1} deltaCount={1.2} />,
    );
    const value = () => container.querySelectorAll(".journal-tile-value")[2]?.textContent;
    expect(value()).toBe("+1.2 kg");
    rerender(<JournalTiles {...base} delta30={1} deltaCount={-0.4} />);
    expect(value()).toBe("-0.4 kg");
    rerender(<JournalTiles {...base} delta30={null} deltaCount={0} />);
    expect(value()).toBe("—");
  });
});
