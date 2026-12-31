import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PkResultView } from "../organisms/PkResultView/PkResultView";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PkResultView flows", () => {
  it("passes a throw request to onThrow", () => {
    const onThrow = vi.fn();
    const match = {
      id: "m1",
      status: "finished",
      opponent: { id: "u2", name: "Bob" },
      winnerId: "u1",
      result: {
        winnerId: "u1",
        tieBreak: "score",
        scores: { u1: 20, u2: 10 },
        breakdown: {
          u1: { durationMs: 1, totalVolumeKg: 1, exercises: [] },
          u2: { durationMs: 1, totalVolumeKg: 1, exercises: [] },
        },
      },
    } as never;
    const { container } = render(
      <PkResultView
        match={match}
        user={{ id: "u1", name: "Ada" } as never}
        onThrow={onThrow}
        onBack={vi.fn()}
      />,
    );
    fireEvent.click(container.querySelector(".throw-item-button") as HTMLElement);
    expect(onThrow).toHaveBeenCalledWith(expect.objectContaining({
      toUser: { id: "u2", name: "Bob" },
      count: 1,
      source: "pk",
      matchId: "m1",
    }));
    const request = onThrow.mock.calls[0][0] as { toEl: Element | null };
    expect(request.toEl).toBeInstanceOf(Element);
  });
});
