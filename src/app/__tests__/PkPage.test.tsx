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
      match?: { status?: string } | null;
      loading?: boolean;
      onRespond: (accept: boolean) => void;
      onOpenExercisePicker: () => void;
      onRespondProposal: (id: string, approve: boolean) => void;
      onReady: () => void;
      onCancel: () => void;
      onResume: (match: { id: string }) => void;
      onOpenResult: (id: string) => void;
      onBack: () => void;
    }) => (
      <div>
        <span data-testid="status">{props.match?.status}</span>
        <span data-testid="loading">{String(props.loading)}</span>
        <button type="button" onClick={() => props.onRespond(true)}>accept</button>
        <button type="button" onClick={() => props.onRespond(false)}>decline</button>
        <button type="button" onClick={props.onOpenExercisePicker}>picker</button>
        <button type="button" onClick={() => props.onRespondProposal("p1", true)}>proposal</button>
        <button type="button" onClick={props.onReady}>ready</button>
        <button type="button" onClick={props.onCancel}>cancel</button>
        <button type="button" onClick={() => props.onResume({ id: "m1" })}>resume</button>
        <button type="button" onClick={() => props.onOpenResult("m1")}>result</button>
        <button type="button" onClick={props.onBack}>back</button>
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
  match: { id: "m1", status: "inviting" },
  closedReason: null,
  busy: false,
  refresh: vi.fn(),
  respond: vi.fn(async (accept: boolean) => (accept ? { id: "m1" } : null)),
  respondProposal: vi.fn(async () => undefined),
  ready: vi.fn(async () => null),
  cancel: vi.fn(async () => undefined),
  ...overrides,
});

beforeEach(() => {
  mocks.usePkMatch.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("PkPage", () => {
  it("responds, opens pickers, cancels and passes callbacks", async () => {
    const state = matchState();
    mocks.usePkMatch.mockReturnValue(state);
    const props = baseProps();
    render(<PkPage {...props} />);
    expect(screen.getByTestId("status")).toHaveTextContent("inviting");

    fireEvent.click(screen.getByText("accept"));
    await waitFor(() => expect(state.respond).toHaveBeenCalledWith(true));
    fireEvent.click(screen.getByText("decline"));
    await waitFor(() => expect(props.onBack).toHaveBeenCalled());
    fireEvent.click(screen.getByText("picker"));
    expect(props.onOpenExercisePicker).toHaveBeenCalledWith("m1");
    fireEvent.click(screen.getByText("proposal"));
    expect(state.respondProposal).toHaveBeenCalledWith("p1", true);
    fireEvent.click(screen.getByText("resume"));
    expect(props.onResumeSession).toHaveBeenCalledWith({ id: "m1" });
    fireEvent.click(screen.getByText("result"));
    expect(props.onOpenResult).toHaveBeenCalledWith("m1");
    fireEvent.click(screen.getByText("back"));
    expect(props.onBack).toHaveBeenCalled();
    props.onBack.mockClear();

    fireEvent.click(screen.getByText("cancel"));
    await waitFor(() => expect(state.cancel).toHaveBeenCalled());
    await waitFor(() => expect(props.onBack).toHaveBeenCalledTimes(1));
    state.cancel.mockRejectedValueOnce(new Error("Cancel failed"));
    fireEvent.click(screen.getByText("cancel"));
    await waitFor(() => expect(state.cancel).toHaveBeenCalledTimes(2));
    expect(props.onBack).toHaveBeenCalledTimes(1);

    cleanup();
    const acceptOnly = matchState({ respond: vi.fn(async () => ({ id: "m1" })) });
    mocks.usePkMatch.mockReturnValue(acceptOnly);
    const propsSecond = baseProps();
    render(<PkPage {...propsSecond} />);
    fireEvent.click(screen.getByText("decline"));
    await waitFor(() => expect(acceptOnly.respond).toHaveBeenCalledWith(false));
    expect(propsSecond.onBack).not.toHaveBeenCalled();
  });

  it("handles ready entry once and refreshes when the match is not active", async () => {
    const activeData = { match: { id: "m1", status: "active" }, session: { id: "s1" }, list: { id: "l1" } };
    const state = matchState({ ready: vi.fn(async () => activeData) });
    mocks.usePkMatch.mockReturnValue(state);
    const props = baseProps();
    render(<PkPage {...props} />);
    fireEvent.click(screen.getByText("ready"));
    await waitFor(() => expect(props.onStartSession).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText("ready"));
    await waitFor(() => expect(props.onStartSession).toHaveBeenCalledTimes(1));
    expect(props.onStartSession).toHaveBeenCalledWith({ match: activeData.match, session: activeData.session, list: activeData.list });
    cleanup();

    const waiting = matchState({ ready: vi.fn(async () => ({ match: { id: "m1", status: "waiting" }, session: null, list: null })) });
    mocks.usePkMatch.mockReturnValue(waiting);
    const propsWaiting = baseProps();
    render(<PkPage {...propsWaiting} />);
    fireEvent.click(screen.getByText("ready"));
    await waitFor(() => expect(waiting.refresh).toHaveBeenCalled());
    expect(propsWaiting.onStartSession).not.toHaveBeenCalled();
    cleanup();

    const missing = matchState({ ready: vi.fn(async () => ({ match: { id: "m1", status: "active" }, session: null, list: { id: "l1" } })) });
    mocks.usePkMatch.mockReturnValue(missing);
    const propsMissing = baseProps();
    render(<PkPage {...propsMissing} />);
    fireEvent.click(screen.getByText("ready"));
    await waitFor(() => expect(missing.refresh).toHaveBeenCalled());
    expect(propsMissing.onStartSession).not.toHaveBeenCalled();
  });

  it("auto-enters an active match once unless the user finished, and handles missing ids", async () => {
    const activeData = { match: { id: "m1", status: "active" }, session: { id: "s1" }, list: { id: "l1" } };
    const state = matchState({ match: { id: "m1", status: "active" }, ready: vi.fn(async () => activeData) });
    mocks.usePkMatch.mockReturnValue(state);
    const props = baseProps();
    render(<PkPage {...props} />);
    await waitFor(() => expect(props.onStartSession).toHaveBeenCalledTimes(1));
    expect(mocks.usePkMatch).toHaveBeenCalled();

    const finishedState = matchState({
      match: { id: "m2", status: "active", self: { finishedAt: "2026-01-01T00:00:00Z" } },
      ready: vi.fn(async () => activeData),
    });
    mocks.usePkMatch.mockReturnValue(finishedState);
    const propsFinished = baseProps();
    render(<PkPage {...propsFinished} matchId="m2" />);
    await act(async () => {});
    expect(propsFinished.onStartSession).not.toHaveBeenCalled();
    cleanup();

    const noMatchIdState = matchState();
    mocks.usePkMatch.mockReturnValue(noMatchIdState);
    const propsNoId = baseProps();
    render(<PkPage {...propsNoId} matchId={null} />);
    fireEvent.click(screen.getByText("picker"));
    expect(propsNoId.onOpenExercisePicker).not.toHaveBeenCalled();
  });

  it("ignores a ready response that arrives after unmount", async () => {
    let resolveReady: ((value: unknown) => void) | undefined;
    const pending = new Promise((resolve) => {
      resolveReady = resolve;
    });
    const state = matchState({
      match: { id: "m1", status: "active" },
      ready: vi.fn(() => pending),
    });
    mocks.usePkMatch.mockReturnValue(state);
    const props = baseProps();
    const view = render(<PkPage {...props} />);
    view.unmount();
    await act(async () => {
      resolveReady?.({
        match: { id: "m1", status: "active" },
        session: { id: "s1" },
        list: { id: "l1" },
      });
      await pending;
    });
    expect(props.onStartSession).not.toHaveBeenCalled();
  });

  it("passes proposed exercise ids to the picker and ignores rejected actions", async () => {
    const state = matchState({
      match: {
        id: "m1",
        status: "active",
        self: { finishedAt: "2026-01-01T00:00:00Z" },
        exercises: [{ exerciseId: "1" }, { exerciseId: "2" }],
      },
      respond: vi.fn(async () => { throw new Error("respond failed"); }),
      respondProposal: vi.fn(async () => { throw new Error("proposal failed"); }),
      ready: vi.fn(async () => { throw new Error("ready failed"); }),
    });
    mocks.usePkMatch.mockReturnValue(state);
    const props = baseProps();
    render(<PkPage {...props} />);
    fireEvent.click(screen.getByText("picker"));
    expect(props.onOpenExercisePicker).toHaveBeenCalledWith("m1", ["1", "2"]);
    fireEvent.click(screen.getByText("accept"));
    fireEvent.click(screen.getByText("proposal"));
    fireEvent.click(screen.getByText("ready"));
    await waitFor(() => expect(state.ready).toHaveBeenCalled());
    expect(props.onBack).not.toHaveBeenCalled();
  });

  it("ignores an auto-ready rejection from the active match effect", async () => {
    const state = matchState({
      match: { id: "m1", status: "active", self: null },
      ready: vi.fn(async () => { throw new Error("ready down"); }),
    });
    mocks.usePkMatch.mockReturnValue(state);
    const props = baseProps();
    render(<PkPage {...props} />);
    await waitFor(() => expect(state.ready).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    expect(props.onStartSession).not.toHaveBeenCalled();
  });

  it("handles a zero match id and an empty match state", async () => {
    const activeData = { match: { id: "", status: "active" }, session: { id: "s1" }, list: { id: "l1" } };
    const state = matchState({ match: { id: "", status: "active" }, ready: vi.fn(async () => activeData) });
    mocks.usePkMatch.mockReturnValue(state);
    const props = baseProps();
    render(<PkPage {...props} />);
    await waitFor(() => expect(props.onStartSession).toHaveBeenCalledTimes(1));
    cleanup();

    const emptyState = matchState({ match: null, closedReason: "ended" });
    mocks.usePkMatch.mockReturnValue(emptyState);
    const emptyProps = baseProps();
    render(<PkPage {...emptyProps} />);
    expect(screen.getByTestId("loading")).toHaveTextContent("false");
    fireEvent.click(screen.getByText("picker"));
    expect(emptyProps.onOpenExercisePicker).toHaveBeenCalledWith("m1");
  });
});
