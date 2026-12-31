import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PkResultView } from "../organisms/PkResultView/PkResultView";

import "../../utils/i18n";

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

vi.mock("../atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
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

describe("PkResultView tie-breaks and opponent win", () => {
const match = (tieBreak: string, winnerId: string) =>
    ({
      id: "m1",
      status: "finished",
      opponent: { id: "u2", name: "Bob" },
      winnerId,
      result: {
        winnerId,
        tieBreak,
        scores: { u1: 10, u2: 20 },
        breakdown: {
          u1: { durationMs: 1, totalVolumeKg: 1, exercises: [] },
          u2: { durationMs: 1, totalVolumeKg: 1, exercises: [] },
        },
      },
    }) as never;

it("renders duration, volume, draw notes and the opponent winning", () => {
    for (const tieBreak of ["duration", "volume", "draw"]) {
      const { container, unmount } = render(
        <PkResultView match={match(tieBreak, "u2")} user={{ id: "u1", name: "Ada" } as never} onBack={vi.fn()} />,
      );
      expect(container.querySelector(".pk-result-tiebreak")).toBeInTheDocument();
      expect(container.querySelector(".pk-result-headline")?.getAttribute("role")).toBe("status");
      expect(container.querySelectorAll(".pk-result-score.is-winner")).toHaveLength(1);
      unmount();
    }
  });

it("renders waiting, draw, email-name and zero-score fallbacks", () => {
    const waiting = render(<PkResultView match={null} user={null} onBack={vi.fn()} />);
    expect(waiting.container.querySelector(".pk-result-card--waiting")).toBeInTheDocument();
    expect(waiting.container.textContent).toContain("?");
    waiting.unmount();

    const breakdown = {
      u1: { durationMs: 1, totalVolumeKg: 1, exercises: [] },
      u2: { durationMs: 1, totalVolumeKg: 1, exercises: [] },
    };
    const byEmail = render(
      <PkResultView
        match={{
          id: "m1",
          status: "finished",
          opponent: { id: "u2", email: "bob@example.com" },
          result: { winnerId: "u1", scores: { u1: 5, u2: 3 }, breakdown },
        } as never}
        user={{ id: "u1", email: "ada@example.com" } as never}
        onBack={vi.fn()}
      />,
    );
    expect(byEmail.container.textContent).toContain("ada@example.com");
    expect(byEmail.container.textContent).toContain("bob@example.com");
    byEmail.unmount();

    const draw = render(
      <PkResultView
        match={{
          id: "m1",
          status: "finished",
          opponent: { name: "Bob" },
          result: { winnerId: null, scores: {}, breakdown },
        } as never}
        user={{ id: "u1", name: "Ada" } as never}
        onBack={vi.fn()}
      />,
    );
    expect(draw.container.querySelector(".pk-result-headline")?.textContent).toBeTruthy();
    expect(draw.container.querySelector(".pk-result-throw")).toBeNull();
    draw.unmount();

    const zero = render(
      <PkResultView
        match={{
          id: "m1",
          status: "finished",
          opponent: { id: "u2", name: "Bob" },
          result: { winnerId: "u1", scores: {}, breakdown },
        } as never}
        user={{ id: "u1", name: "Ada" } as never}
        onBack={vi.fn()}
      />,
    );
    expect(zero.container.querySelector(".pk-result-throw")).toBeInTheDocument();
    expect(zero.container.querySelector(".pk-result-score")?.textContent).toBe("0");
    zero.unmount();
  });
  });
