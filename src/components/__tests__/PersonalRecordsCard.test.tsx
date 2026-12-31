import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PersonalRecordsCard } from "../organisms/PersonalRecordsCard/PersonalRecordsCard";

import "../../utils/i18n";

import type { Exercise, Session } from "../../types/index";

afterEach(() => {
  vi.restoreAllMocks();
});

const session = {
  id: "s1",
  completedAt: "2026-01-01T10:00:00Z",
  sets: [{ exercise_id: "1", reps: 10, weight: 50, weight_unit: "kg" }],
} as unknown as Session;

const exercises = [{ id: "1", name: "Bench Press" }] as unknown as Exercise[];

describe("PersonalRecordsCard", () => {
  it("enables View more only when a record exists and calls onViewMore", () => {
    const onViewMore = vi.fn();
    const { container, rerender } = render(
      <PersonalRecordsCard sessions={[session]} exercises={exercises} onViewMore={onViewMore} />,
    );
    const button = container.querySelector("button") as HTMLButtonElement;
    expect(button).not.toBeDisabled();
    fireEvent.click(button);
    expect(onViewMore).toHaveBeenCalledTimes(1);

    // Without a callback the click is a harmless no-op.
    rerender(<PersonalRecordsCard sessions={[session]} exercises={exercises} />);
    expect(() => fireEvent.click(button)).not.toThrow();

    rerender(<PersonalRecordsCard sessions={[]} exercises={exercises} onViewMore={onViewMore} />);
    expect(container.querySelector("button")).toBeDisabled();
  });
});
