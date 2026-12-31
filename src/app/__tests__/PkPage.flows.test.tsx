import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PkPage } from "../PkPage/PkPage";

import "../../utils/i18n";

const mocks = vi.hoisted(() => ({ usePkMatch: vi.fn() }));

vi.mock("../../hooks/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../hooks/index")>();
  return {
    ...actual,
    usePkMatch: (...args: unknown[]) => mocks.usePkMatch(...args),
  };
});

vi.mock("../../components/organisms/PkMatchView/PkMatchView", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../components/organisms/PkMatchView/PkMatchView")>();
  return {
    ...actual,
    PkMatchView: (props: {
      onOpenExercisePicker: () => void;
      onReady: () => void;
    }) => (
      <div>
        <button type="button" onClick={props.onOpenExercisePicker}>picker</button>
        <button type="button" onClick={props.onReady}>ready</button>
      </div>
    ),
  };
});

const baseProps = () => ({
  banner: null,
  matchId: "m1" as string | null,
  user: { id: "u1" },
  showError: vi.fn(),
  translate: vi.fn((key: string) => key),
  onOpenExercisePicker: vi.fn(),
  onStartSession: vi.fn(),
  onResumeSession: vi.fn(),
  onOpenResult: vi.fn(),
  onBack: vi.fn(),
});

const matchState = (overrides: Record<string, unknown> = {}) => ({
  match: { id: "m1", status: "active", self: null },
  closedReason: null,
  busy: false,
  refresh: vi.fn(),
  respond: vi.fn(async () => null),
  respondProposal: vi.fn(async () => undefined),
  ready: vi.fn(async () => null),
  cancel: vi.fn(async () => undefined),
  ...overrides,
});

beforeEach(() => {
  mocks.usePkMatch.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("PkPage flows", () => {
  it("refreshes when the auto-ready reply cannot open a session", async () => {
    const state = matchState();
    mocks.usePkMatch.mockReturnValue(state);
    const props = baseProps();
    render(<PkPage {...props} />);
    await waitFor(() => expect(state.refresh).toHaveBeenCalled());
    expect(props.onStartSession).not.toHaveBeenCalled();
  });

  it("does not re-enter a match that was already entered", async () => {
    const activeData = { match: { id: "m1", status: "active" }, session: { id: "s1" }, list: { id: "l1" } };
    let state = matchState({ ready: vi.fn(async () => activeData) });
    mocks.usePkMatch.mockImplementation(() => state);
    const props = baseProps();
    const view = render(<PkPage {...props} />);
    await waitFor(() => expect(props.onStartSession).toHaveBeenCalledTimes(1));

    // Finished flag suppresses the effect, then clearing it re-runs it.
    state = matchState({
      match: { id: "m1", status: "active", self: { finishedAt: "2026-01-01T00:00:00Z" } },
      ready: vi.fn(async () => activeData),
    });
    view.rerender(<PkPage {...props} />);
    state = matchState({ ready: vi.fn(async () => activeData) });
    view.rerender(<PkPage {...props} />);
    await act(async () => { await Promise.resolve(); });
    expect(props.onStartSession).toHaveBeenCalledTimes(1);
    expect(mocks.usePkMatch.mock.results.at(-1)?.value.ready).not.toHaveBeenCalled();
  });

  it("includes pending and approved proposals in the picker ids", () => {
    const state = matchState({
      match: {
        id: "m1",
        status: "active",
        self: { finishedAt: "2026-01-01T00:00:00Z" },
        exercises: [],
        proposals: [
          { exerciseId: "p1", status: "pending" },
          { exerciseId: "p2", status: "approved" },
          { exerciseId: "p3", status: "rejected" },
        ],
      },
    });
    mocks.usePkMatch.mockReturnValue(state);
    const props = baseProps();
    render(<PkPage {...props} />);
    fireEvent.click(screen.getByText("picker"));
    expect(props.onOpenExercisePicker).toHaveBeenCalledWith("m1", ["p1", "p2"]);
  });
});
