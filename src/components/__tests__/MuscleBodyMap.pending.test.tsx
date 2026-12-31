import { act, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MuscleBodyMap } from "../molecules/MuscleBodyMap/MuscleBodyMap";

const gate = vi.hoisted(() => {
  let release: () => void = () => {};
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
});

vi.mock("../../lib/index", () => ({
  localizedMuscleLabel: (slug: string) => slug,
  MUSCLES: ["chest"],
}));

vi.mock("../../lib/body-paths", async () => {
  await gate.promise;
  return {
    default: {
      male: {
        front: { vb: "0 0 10 10", p: { chest: ["M0 0"] } },
        back: { vb: "0 0 10 10", p: {} },
      },
      female: {
        front: { vb: "0 0 10 10", p: { chest: ["M0 0"] } },
        back: { vb: "0 0 10 10", p: {} },
      },
    },
  };
});

describe("MuscleBodyMap shared pending import", () => {
  it("shares one pending geometry import between two mounted maps", async () => {
    const first = render(<MuscleBodyMap levels={{ chest: 1 }} />);
    const second = render(<MuscleBodyMap levels={{ chest: 2 }} />);
    expect(first.container.querySelector("svg.bm-v")).toBeNull();
    expect(second.container.querySelector("svg.bm-v")).toBeNull();

    await act(async () => {
      gate.release();
      await gate.promise;
    });
    await waitFor(() => expect(first.container.querySelector(".bm-m")).toBeInTheDocument());
    await waitFor(() => expect(second.container.querySelector(".bm-m")).toBeInTheDocument());
  });
});
