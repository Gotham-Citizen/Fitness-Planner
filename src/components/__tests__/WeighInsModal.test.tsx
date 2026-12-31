import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Components
import { WeighInsModal } from "../molecules";

// Utils
import "../../utils/i18n";

const mediaQuery = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const week = (
  key: string,
  avg: number,
  delta: number | null,
  entries: Array<{ id: string; loggedAt: string; weight: number; unit: "kg" }>,
) => ({
  key,
  avg,
  n: entries.length,
  delta,
  entries: entries.map((entry) => ({
    ...entry,
    t: new Date(entry.loggedAt).getTime(),
    y: entry.weight,
  })),
});

describe("WeighInsModal branches", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows the empty state and closes from Done and the close button", () => {
    const onClose = vi.fn();
    const { container } = render(
      <WeighInsModal groups={[]} unit="kg" onDeleteWeighIn={vi.fn()} onClose={onClose} />,
    );
    expect(container.querySelector(".balance-hint")?.textContent).toContain("No weigh-ins yet.");
    expect(container.querySelector(".bw-history-weeks")).toBeNull();

    fireEvent.click(container.querySelector(".modal-footer button") as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(container.querySelector(".modal-header button") as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("shows a positive weekly delta and no delta for the oldest week", () => {
    const groups = [
      week("2026-01-11", 71.5, 1.5, [
        { id: "w2", loggedAt: "2026-01-12T08:00:00Z", weight: 71.5, unit: "kg" },
      ]),
      week("2026-01-04", 70, null, [
        { id: "w1", loggedAt: "2026-01-05T08:00:00Z", weight: 70, unit: "kg" },
      ]),
    ];
    const { container } = render(
      <WeighInsModal groups={groups as never} unit="kg" onDeleteWeighIn={vi.fn()} onClose={vi.fn()} />,
    );
    expect(container.textContent).toContain("Weigh-ins (2)");
    expect(container.querySelectorAll(".bw-history-weeks section")).toHaveLength(2);
    const deltas = container.querySelectorAll(".bw-week-delta");
    expect(deltas).toHaveLength(1);
    expect(deltas[0].textContent).toContain("+1.5 kg");

    const buttons = container.querySelectorAll<HTMLButtonElement>(".bw-history-row button");
    expect(buttons).toHaveLength(2);
    expect(buttons[0].textContent).toContain("Delete");
    expect(buttons[0]).toBeEnabled();
    expect(buttons[0]).not.toHaveAttribute("aria-busy");
  });

  it("shows a negative weekly delta and marks the deleting row busy and the others disabled", () => {
    const groups = [
      week("2026-01-11", 69.5, -0.5, [
        { id: "w1", loggedAt: "2026-01-12T08:00:00Z", weight: 69.5, unit: "kg" },
        { id: "w2", loggedAt: "2026-01-13T08:00:00Z", weight: 69.5, unit: "kg" },
      ]),
    ];
    const { container } = render(
      <WeighInsModal
        groups={groups as never}
        unit="kg"
        deletingId="w1"
        onDeleteWeighIn={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const deltas = container.querySelectorAll(".bw-week-delta");
    expect(deltas).toHaveLength(1);
    expect(deltas[0].textContent).toContain("-0.5 kg");
    expect(deltas[0].textContent).not.toContain("+");

    const buttons = container.querySelectorAll<HTMLButtonElement>(".bw-history-row button");
    expect(buttons).toHaveLength(2);
    const busy = Array.from(buttons).find((b) => b.getAttribute("aria-busy") === "true");
    expect(busy).toBeDefined();
    expect(busy?.textContent).toContain("…");
    expect(busy).toBeDisabled();
    const other = Array.from(buttons).find((b) => b !== busy);
    expect(other).toBeDisabled();
    expect(other?.textContent).toContain("Delete");
  });

  it("calls onDeleteWeighIn when the hold completes", async () => {
    vi.useFakeTimers();
    let frame = 0;
    const pending = new Map<number, number>();
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      frame += 1;
      const id = frame;
      const timer = window.setTimeout(() => {
        pending.delete(id);
        cb(frame * 2000);
      }, 0);
      pending.set(id, timer);
      return id;
    }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn((id: number) => {
      const timer = pending.get(id);
      if (timer) window.clearTimeout(timer);
      pending.delete(id);
    }));
    const onDeleteWeighIn = vi.fn();
    const groups = [
      week("2026-01-11", 70, null, [
        { id: "w1", loggedAt: "2026-01-12T08:00:00Z", weight: 70, unit: "kg" },
      ]),
    ];
    const { container } = render(
      <WeighInsModal groups={groups as never} unit="kg" onDeleteWeighIn={onDeleteWeighIn} onClose={vi.fn()} />,
    );
    const button = container.querySelector(".bw-history-row button") as HTMLButtonElement;
    fireEvent.keyDown(button, { key: " " });
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(onDeleteWeighIn).toHaveBeenCalledWith("w1");
  });
});
