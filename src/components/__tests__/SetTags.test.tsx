import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SetTags } from "../molecules";

import "../../utils/i18n";

afterEach(() => {
  vi.useRealTimers();
});

describe("SetTags", () => {
it("renders formatted sets with optional effort tags", () => {
    const sets = [
      { id: "s1", reps: 8, weight: 80, weight_unit: "kg" as const, rir: 2 },
      { reps: 10, weight: 60, weight_unit: "kg" as const, rir: 3 },
    ];
    const { rerender } = render(
      <SetTags sets={sets} showEffort formatSet={(s) => `${s.reps} reps`} />,
    );
    expect(screen.getByText(/8 reps/)).toBeInTheDocument();
    expect(screen.getAllByText(/·/)).toHaveLength(2);
    rerender(<SetTags sets={sets} showEffort={false} formatSet={(s, i) => `${i + 1}: ${s.reps}`} />);
    expect(screen.getByText("2: 10")).toBeInTheDocument();
    expect(screen.queryByText(/·/)).toBeNull();
  });

  it("renders tags and effort when enabled", () => {
    render(<SetTags sets={[{ id: "1", reps: 5, weight: 100, rir: 2 }, { reps: 5, weight: 100 }]} showEffort formatSet={(s, i) => `${i + 1}: ${s.reps}`} />);
    expect(screen.getAllByText(/1:/).length).toBeGreaterThan(0);
  });

  it("handles empty sets", () => {
    const { container } = render(<SetTags sets={null} showEffort={false} formatSet={() => "x"} />);
    expect(container.textContent).toBe("");
  });
  });
