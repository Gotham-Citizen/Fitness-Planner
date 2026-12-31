import { act, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MuscleBodyMap } from "../molecules/MuscleBodyMap/MuscleBodyMap";

vi.mock("../../lib/index", () => ({
  localizedMuscleLabel: (slug: string) => slug,
  MUSCLES: ["chest"],
}));

vi.mock("../../lib/body-paths", () => {
  throw new Error("geometry unavailable");
});

describe("MuscleBodyMap failed geometry load", () => {
  it("keeps the placeholder when the lazy geometry import rejects", async () => {
    const { container } = render(<MuscleBodyMap levels={{ chest: 2 }} />);
    await act(async () => {
      for (let i = 0; i < 10; i += 1) await Promise.resolve();
    });
    expect(container.querySelector(".bm-ph")).toBeInTheDocument();
    expect(container.querySelector("svg.bm-v")).toBeNull();
  });
});
