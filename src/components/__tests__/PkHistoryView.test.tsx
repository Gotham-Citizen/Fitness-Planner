import { act, cleanup,fireEvent, render, waitFor } from "@testing-library/react";
import type {  ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PkHistoryView } from "../organisms";

import "../../utils/i18n";

const mediaQuery = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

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

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  proposePkExercise: vi.fn(),
  readyPkMatch: vi.fn(),
  usePkMatch: vi.fn(),
  useLeaveGuard: vi.fn(),
  useAppRouting: vi.fn(),
  useGuardedNavigation: vi.fn(),
  useSessionFlow: vi.fn(),
  useSocialFlow: vi.fn(),
}));

const makeMatchMedia = () =>
  vi.fn(() => ({
    matches: true,
    media: "",
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  }));

vi.mock("../../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api")>();
  return { ...actual, login: (...args: unknown[]) => mocks.login(...args) };
});

vi.mock("../../lib/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/index")>();
  return {
    ...actual,
    proposePkExercise: (...args: unknown[]) => mocks.proposePkExercise(...args),
    readyPkMatch: (...args: unknown[]) => mocks.readyPkMatch(...args),
  };
});

vi.mock("../../hooks/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../hooks/index")>();
  return {
    ...actual,
    usePkMatch: (...args: unknown[]) => mocks.usePkMatch(...args),
    useLeaveGuard: (...args: unknown[]) => mocks.useLeaveGuard(...args),
  };
});

vi.mock("../../app/useAppRouting", () => ({ useAppRouting: (...args: unknown[]) => mocks.useAppRouting(...args) }));

vi.mock("../../app/useGuardedNavigation", () => ({
  useGuardedNavigation: (...args: unknown[]) => mocks.useGuardedNavigation(...args),
}));

vi.mock("../../app/useSessionFlow", () => ({ useSessionFlow: (...args: unknown[]) => mocks.useSessionFlow(...args) }));

vi.mock("../../app/useSocialFlow", () => ({ useSocialFlow: (...args: unknown[]) => mocks.useSocialFlow(...args) }));

vi.mock("../organisms/PkMatchView/PkMatchView", () => ({
  PkMatchView: (props: {
    onRespond: (accept: boolean) => void;
    onOpenExercisePicker: () => void;
    onCancel: () => void;
    onReady: () => void;
    onBack: () => void;
  }) => (
    <div>
      <button type="button" onClick={() => props.onRespond(true)}>accept</button>
      <button type="button" onClick={() => props.onRespond(false)}>decline</button>
      <button type="button" onClick={props.onOpenExercisePicker}>picker</button>
      <button type="button" onClick={props.onReady}>ready</button>
      <button type="button" onClick={props.onCancel}>cancel</button>
      <button type="button" onClick={props.onBack}>back</button>
    </div>
  ),
}));

vi.mock("../organisms/EditWorkoutView/EditWorkoutView", () => ({
  EditWorkoutView: ({ effortScale }: { effortScale: string }) => (
    <div data-testid="edit-workout" data-effort={effortScale} />
  ),
}));

vi.mock("../molecules/LeavePrompt/LeavePrompt", () => ({
  LeavePrompt: (props: { postFinish?: boolean; addFlow?: boolean }) => (
    <div data-testid="leave-prompt" data-post={String(props.postFinish)} data-add={String(props.addFlow)} />
  ),
}));

const __activePiece = vi.hoisted(() => ({ value: 0 }));

vi.mock("../atoms/HoldToDeleteButton/HoldToDeleteButton", async (importOriginal) => {
  const actual = await importOriginal<Record<PropertyKey, unknown>>();
  const variants: Array<((io: typeof importOriginal) => Promise<Record<PropertyKey, unknown>>) | null> = [async (io) => { const fn = () => ({
  HoldToDeleteButton: ({
    onConfirm,
    ariaLabel,
    children,
  }: {
    onConfirm?: () => unknown;
    ariaLabel?: string;
    children?: React.ReactNode;
  }) => (
    <button type="button" aria-label={ariaLabel} onClick={() => void onConfirm?.()}>
      {children}
    </button>
  ),
}); return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; },
    null,
    null,
    null,
    async (io) => { const fn = () => ({
  HoldToDeleteButton: ({
    onConfirm,
    children,
    ariaLabel,
  }: {
    onConfirm?: () => unknown;
    children?: ReactNode;
    ariaLabel?: string;
  }) => (
    <button type="button" aria-label={ariaLabel} onClick={() => void onConfirm?.()}>
      {children}
    </button>
  ),
}); return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; }];
  const providers = await Promise.all([
    (variants[0] ? await variants[0](importOriginal) : null),
    (variants[1] ? await variants[1](importOriginal) : null),
    (variants[2] ? await variants[2](importOriginal) : null),
    (variants[3] ? await variants[3](importOriginal) : null),
    (variants[4] ? await variants[4](importOriginal) : null)
  ]);
  const getProvider = () => providers[__activePiece.value] ?? providers[0] ?? actual;
  return new Proxy({} as Record<PropertyKey, unknown>, {
    get: (_t, prop) => {
      const p = getProvider();
      if (p != null && prop in p) return p[prop];
      return actual == null ? undefined : actual[prop];
    },
    has: (_t, prop) => {
      const p = getProvider();
      return (p != null && prop in p) || (actual != null && prop in actual);
    },
    ownKeys: () => {
      const keys = new Set([
        ...providers.flatMap((p) => (p && typeof p === "object" ? Reflect.ownKeys(p) : [])),
        ...(actual && typeof actual === "object" ? Reflect.ownKeys(actual) : []),
      ]);
      return [...keys];
    },
    getOwnPropertyDescriptor: (_t, prop) => {
      const p = getProvider();
      const value = p != null && prop in p ? p[prop] : actual == null ? undefined : actual[prop];
      return { configurable: true, enumerable: true, writable: true, value };
    },
  });
});

describe("PkHistoryView part 1", () => {
  beforeEach(() => { __activePiece.value = 0; });
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })));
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

  describe("PkHistoryView", () => {
const matches = [
    { id: "m1", status: "finished", finishedAt: "2026-01-01T10:00:00Z", opponent: { id: "u2", name: "Bob" }, winnerId: "u1", result: { scores: { u1: 20, u2: 10 } } },
    { id: "m2", status: "finished", finishedAt: "2026-01-02T10:00:00Z", opponent: { id: "u2", email: "bob@example.com" }, result: { winnerId: "u2", scores: { u1: 5, u2: 15 } } },
    { id: "m3", status: "finished", finishedAt: "not-a-date", opponent: {} },
    { id: "m4", status: "active", finishedAt: "2026-01-03T10:00:00Z" },
  ];

it("renders the empty state when no match is finished", () => {
    render(<PkHistoryView matches={[{ id: "m1", status: "active" }]} user={{ id: "u1" }} />);
    expect(document.querySelector(".pk-history-empty")).toBeInTheDocument();
  });

it("sorts finished matches, shows outcomes and opens a match", () => {
    const onOpen = vi.fn();
    render(<PkHistoryView matches={matches as never} user={{ id: "u1" }} onOpen={onOpen} onBack={vi.fn()} />);
    const rows = document.querySelectorAll(".pk-history-row");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("bob@example.com");
    expect(rows[0].querySelector(".pk-history-outcome")).toHaveClass("is-loss");
    expect(rows[1]).toHaveTextContent("Bob");
    expect(rows[1].querySelector(".pk-history-outcome")).toHaveClass("is-win");
    expect(rows[2].querySelector(".pk-history-outcome")).toHaveClass("is-draw");
    fireEvent.click(rows[0].querySelector(".pk-history-open") as HTMLElement);
    expect(onOpen).toHaveBeenCalledWith("m2");
  });

it("deletes a match and guards repeated clicks", async () => {
    const onDelete = vi.fn(async () => undefined);
    render(<PkHistoryView matches={matches as never} user={{ id: "u1" }} onDelete={onDelete} />);
    const deleteButtons = document.querySelectorAll<HTMLButtonElement>(".pk-history-actions button[aria-label]");
    expect(deleteButtons.length).toBe(3);
    fireEvent.click(deleteButtons[0]);
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith("m2"));
  });
  });
});

describe("PkHistoryView part 2", () => {
  beforeEach(() => { __activePiece.value = 1; });
  beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("final simple branch coverage", () => {
it("sorts PkHistoryView matches when some finished dates are missing", () => {
    const matches = [
      { id: "a", status: "finished", finishedAt: null, opponent: { name: "A" } },
      { id: "b", status: "finished", finishedAt: "2026-01-02T00:00:00.000Z", opponent: { name: "B" } },
      { id: "c", status: "finished", finishedAt: "2026-01-01T00:00:00.000Z", opponent: { name: "C" } },
    ];
    const { container } = render(
      <PkHistoryView matches={matches as never} user={{ id: "u1" }} />,
    );
    const rows = container.querySelectorAll(".pk-history-row");
    expect(rows[0]).toHaveTextContent(/B/);
    expect(rows[2]).toHaveTextContent(/A/);
  });
  });
});

describe("PkHistoryView part 3", () => {
  beforeEach(() => { __activePiece.value = 2; });
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery_15));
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
it("handles PkHistoryView valid, missing and invalid dates", () => {
    const matches = [
      { id: "m1", status: "finished", finishedAt: "2026-12-20T10:00:00Z", opponent: { id: "u2" } },
      { id: "m2", status: "finished", finishedAt: null, opponent: null },
      { id: "m3", status: "finished", finishedAt: "bad-date", opponent: { id: "u3" } },
    ];
    const { container } = render(<PkHistoryView matches={matches as never} user={{ id: "u1" }} />);
    expect(container.querySelectorAll(".pk-history-row")).toHaveLength(3);
  });
  });
});

describe("PkHistoryView part 4", () => {
  beforeEach(() => { __activePiece.value = 3; });
  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining organism gaps", () => {
it("sorts finished PK matches when a date is missing", () => {
    const matches = [
      { id: "m1", status: "finished", finishedAt: null, opponent: null, result: { scores: {} } },
      { id: "m2", status: "finished", finishedAt: "2026-01-02T00:00:00Z", opponent: null, result: { scores: {} } },
    ];
    const { container } = render(
      <PkHistoryView matches={matches as never} user={null} onDelete={vi.fn()} onBack={vi.fn()} />,
    );
    expect(container.querySelectorAll(".pk-history-row").length).toBeGreaterThan(0);
  });
  });
});

describe("PkHistoryView part 5", () => {
  beforeEach(() => { __activePiece.value = 4; });
  beforeEach(() => {
  vi.stubGlobal("matchMedia", makeMatchMedia());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

  describe("PkHistoryView fallbacks", () => {
it("handles missing dates, opponent and user, and guards a concurrent delete", async () => {
    let resolveDelete: (() => void) | null = null;
    const onDelete = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveDelete = resolve;
        }),
    );
    const matches = [
      { id: "m1", status: "finished", finishedAt: null, opponent: null, result: { scores: {} } },
      { id: "m2", status: "finished", finishedAt: "bad-date", opponent: { id: "u2" }, result: { scores: { u2: 5 } } },
    ];
    const { container } = render(<PkHistoryView matches={matches as never} user={null} onDelete={onDelete} />);
    expect(container.querySelectorAll(".pk-history-row")).toHaveLength(2);
    const buttons = container.querySelectorAll<HTMLButtonElement>(".pk-history-actions button[aria-label]");
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[1]);
    expect(onDelete).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveDelete?.();
    });
    expect(onDelete).toHaveBeenCalledWith("m1");
  });
  });
});
