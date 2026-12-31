import { fireEvent,render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PkMatchView } from "../organisms";

import "../../utils/i18n";

import type {  PkMatch } from "../../types/index";

const mediaQuery = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const mediaQuery_15 = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const mediaQuery_16 = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

describe("PkMatchView part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("coverage remaining targets", () => {
it("renders PkMatchView fallback names for nameless approved and pending exercises", () => {
    const match = {
      id: "m1",
      status: "planning",
      creatorId: "u1",
      opponent: { name: "Bob" },
      exercises: [{ id: "e1", name: "" }],
      proposals: [{ id: "p1", name: undefined, status: "pending", proposedBy: "u2" }],
    } as unknown as PkMatch;
    const { container } = render(
      <PkMatchView match={match} userId="u1" onRespondProposal={vi.fn()} onBack={vi.fn()} />,
    );
    expect(container.querySelectorAll(".pk-exercise-row")).toHaveLength(2);
  });
  });
});

describe("PkMatchView part 2", () => {
  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("PkMatchView", () => {
const match = (overrides: Record<string, unknown> = {}) => ({
    id: "m1",
    status: "inviting",
    creatorId: "u1",
    opponent: { name: "Bob" },
    exercises: [],
    proposals: [],
    ...overrides,
  }) as unknown as PkMatch;

it("renders closed, loading and back states", () => {
    const onBack = vi.fn();
    const { rerender } = render(<PkMatchView match={null} closedReason={{ type: "cancelled", name: "Bob" } as never} onBack={onBack} />);
    expect(document.querySelector(".pk-view")).toBeInTheDocument();
    fireEvent.click(document.querySelector(".balance-back") as HTMLElement);
    expect(onBack).toHaveBeenCalled();
    rerender(<PkMatchView match={null} loading onBack={onBack} />);
    expect(document.querySelector(".loading")).toBeInTheDocument();
    rerender(<PkMatchView match={null} closedReason={{ type: "declined", name: "Ann" } as never} onBack={onBack} />);
    expect(document.querySelector(".pk-view")).toBeInTheDocument();
    rerender(<PkMatchView match={null} closedReason={{ type: "ended" } as never} onBack={onBack} />);
    expect(document.querySelector(".pk-view")).toBeInTheDocument();
  });

it("handles inviting and planning actions", () => {
    const onCancel = vi.fn();
    const onRespond = vi.fn();
    const onRespondProposal = vi.fn();
    const onOpenExercisePicker = vi.fn();
    const onReady = vi.fn();
    const { rerender } = render(
      <PkMatchView match={match()} userId="u1" onCancel={onCancel} onRespond={onRespond} onBack={vi.fn()} />,
    );
    fireEvent.click(document.querySelector(".pk-card button") as HTMLElement);
    expect(onCancel).toHaveBeenCalled();
    rerender(<PkMatchView match={match()} userId="u2" onCancel={onCancel} onRespond={onRespond} onBack={vi.fn()} />);
    const respondButtons = document.querySelectorAll<HTMLButtonElement>(".pk-actions button");
    fireEvent.click(respondButtons[0]);
    fireEvent.click(respondButtons[1]);
    expect(onRespond).toHaveBeenCalledWith(true);
    expect(onRespond).toHaveBeenCalledWith(false);

    rerender(
      <PkMatchView
        match={match({
          status: "planning",
          exercises: [{ id: "e1", name: "Squat" }],
          proposals: [
            { id: "p1", name: "Bench", status: "pending", proposedBy: "u2" },
            { id: "p2", name: "Row", status: "pending", proposedBy: "u1" },
          ],
        })}
        userId="u1"
        onRespondProposal={onRespondProposal}
        onOpenExercisePicker={onOpenExercisePicker}
        onReady={onReady}
        onBack={vi.fn()}
      />,
    );
    expect(document.querySelectorAll(".pk-exercise-row")).toHaveLength(3);
    const proposalButtons = document.querySelectorAll<HTMLButtonElement>(".pk-proposal-actions button");
    fireEvent.click(proposalButtons[0]);
    fireEvent.click(proposalButtons[1]);
    expect(onRespondProposal).toHaveBeenCalledWith("p1", true);
    expect(onRespondProposal).toHaveBeenCalledWith("p1", false);
    fireEvent.click(document.querySelector(".pk-propose-open") as HTMLElement);
    expect(onOpenExercisePicker).toHaveBeenCalled();
    fireEvent.click(document.querySelector(".pk-primary") as HTMLElement);
    expect(onReady).toHaveBeenCalled();

    rerender(<PkMatchView match={match({ status: "planning" })} userId="u1" onOpenExercisePicker={onOpenExercisePicker} onBack={vi.fn()} />);
    expect(document.querySelector(".pk-primary")).toBeDisabled();
  });

it("handles active, waiting, finished and ended matches", () => {
    const onResume = vi.fn();
    const onReady = vi.fn();
    const onCancel = vi.fn();
    const onOpenResult = vi.fn();
    const active = match({ status: "active", self: { sessionId: "s1" } });
    const { rerender } = render(<PkMatchView match={active} onResume={onResume} onBack={vi.fn()} />);
    fireEvent.click(document.querySelector(".pk-actions button") as HTMLElement);
    expect(onResume).toHaveBeenCalledWith(active);
    rerender(<PkMatchView match={match({ status: "active", self: {} })} onResume={onResume} onBack={vi.fn()} />);
    expect(document.querySelector(".pk-actions button")).toBeNull();

    rerender(<PkMatchView match={match({ status: "waiting", self: { readyAt: "2026-01-01" } })} onCancel={onCancel} onBack={vi.fn()} />);
    fireEvent.click(document.querySelector(".pk-actions button") as HTMLElement);
    expect(onCancel).toHaveBeenCalledTimes(1);
    rerender(<PkMatchView match={match({ status: "waiting", self: {} })} onReady={onReady} onCancel={onCancel} onBack={vi.fn()} />);
    const waitingButtons = document.querySelectorAll<HTMLButtonElement>(".pk-actions button");
    fireEvent.click(waitingButtons[0]);
    fireEvent.click(waitingButtons[1]);
    expect(onReady).toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(2);

    rerender(<PkMatchView match={match({ status: "finished" })} onOpenResult={onOpenResult} onBack={vi.fn()} />);
    fireEvent.click(document.querySelector(".pk-actions button") as HTMLElement);
    expect(onOpenResult).toHaveBeenCalledWith("m1");
    rerender(<PkMatchView match={match({ status: "declined", result: { reason: "start-timeout" } })} onBack={vi.fn()} />);
    expect(document.querySelector(".pk-hint")).toBeInTheDocument();
    rerender(<PkMatchView match={match({ status: "cancelled" })} onBack={vi.fn()} />);
    expect(document.querySelector(".pk-hint")).toBeInTheDocument();
  });
  });
});

describe("PkMatchView part 3", () => {
  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining organism gaps", () => {
it("shows unknown exercise names in a PK planning match", () => {
    vi.stubGlobal("matchMedia", vi.fn(mediaQuery_15));
    const match = {
      id: "m1",
      status: "planning",
      creatorId: "u1",
      opponent: { name: "Bob" },
      exercises: [{ id: "e1", name: "" }],
      proposals: [{ id: "p1", name: "", status: "pending", proposedBy: "u2" }],
    };
    render(<PkMatchView match={match as never} userId="u1" onBack={vi.fn()} />);
    const rows = document.querySelectorAll(".pk-exercise-row");
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).not.toBe("");
    expect(rows[1].textContent).not.toBe("");
  });
  });
});

describe("PkMatchView part 4", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery_16());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("final simple branch coverage", () => {
it("shows unknown exercise names in PkMatchView approved and pending lists", () => {
    const match = {
      id: "m1",
      status: "planning",
      creatorId: "u1",
      opponent: { name: "Bob" },
      exercises: [{ id: "e1", name: "" }],
      proposals: [{ id: "p1", name: "", status: "pending", proposedBy: "u2" }],
    };
    const { container } = render(
      <PkMatchView match={match as never} userId="u1" onBack={vi.fn()} />,
    );
    expect(container.querySelectorAll(".pk-exercise-row")).toHaveLength(2);
    expect(container.querySelector(".pk-proposal-name")).toBeInTheDocument();
  });
  });
});
