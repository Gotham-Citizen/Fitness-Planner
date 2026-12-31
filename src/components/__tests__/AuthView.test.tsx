import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import type {  ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthView } from "../organisms";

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

describe("AuthView (part 1)", () => {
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

describe("AuthView branches", () => {
it("skips focus restore without an element, handles Escape keys and login errors", async () => {
    const activeSpy = vi.spyOn(document, "activeElement", "get").mockReturnValue({} as Element);
    const first = render(<AuthView onAuth={vi.fn()} />);
    first.unmount();
    expect(activeSpy).toBeDefined();
    activeSpy.mockRestore();

    const onBack = vi.fn();
    const { container } = render(<AuthView onAuth={vi.fn()} onBack={onBack} />);
    fireEvent.keyDown(document, { key: "a" });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onBack).toHaveBeenCalledTimes(1);

    const inputs = container.querySelectorAll<HTMLInputElement>(".auth-input");
    fireEvent.change(inputs[0], { target: { value: "a@b.com" } });
    fireEvent.change(inputs[1], { target: { value: "secret" } });

    mocks.login.mockRejectedValueOnce({ status: 401 });
    fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    await waitFor(() => expect(container.querySelector(".auth-error")).toBeInTheDocument());

    mocks.login.mockRejectedValueOnce({ status: 500 });
    fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    await waitFor(() => expect(mocks.login).toHaveBeenCalledTimes(2));
    expect(container.querySelector(".auth-error")).toBeInTheDocument();
  });
  });
});

describe("AuthView (part 2)", () => {
beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AuthView signup wizard", () => {
it("walks all steps and signs up", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ user: { id: "u2", name: "Alex" } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })));
    const raf = vi.fn((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });
    vi.stubGlobal("requestAnimationFrame", raf);
    const onAuth = vi.fn().mockResolvedValue(undefined);
    const { container } = render(<AuthView initialMode="signup" onAuth={onAuth} onBack={vi.fn()} />);
    const form = () => container.querySelector("form") as HTMLFormElement;
    const submit = () => fireEvent.submit(form());
    const next = () => fireEvent.click(container.querySelector(".auth-step-next") as HTMLElement);

    fireEvent.change(container.querySelector(".auth-input") as HTMLElement, { target: { value: "Alex" } });
    next();
    await waitFor(() => expect(container.querySelectorAll(".auth-option").length).toBeGreaterThan(0));
    fireEvent.click(container.querySelectorAll(".auth-option")[0]);
    next();
    await waitFor(() => expect(container.querySelectorAll(".auth-option").length).toBeGreaterThan(0));
    const goalOptions = container.querySelectorAll(".auth-options");
    fireEvent.click(goalOptions[0].querySelector(".auth-option") as HTMLElement);
    fireEvent.click(goalOptions[1].querySelector(".auth-option") as HTMLElement);
    next();
    await waitFor(() => expect(container.querySelectorAll(".auth-option").length).toBeGreaterThan(0));
    fireEvent.click(container.querySelectorAll(".auth-option")[0]);
    next();
    await waitFor(() => expect(container.querySelector(".auth-options-days")).toBeInTheDocument());
    fireEvent.click(container.querySelector(".auth-options-days .auth-option") as HTMLElement);
    next();
    await waitFor(() => expect(container.querySelectorAll(".auth-option").length).toBeGreaterThan(0));
    fireEvent.click(container.querySelectorAll(".auth-option")[0]);
    next();
    await waitFor(() => expect(container.querySelector('input[type="number"]')).toBeInTheDocument());
    fireEvent.change(container.querySelector('input[type="number"]') as HTMLElement, { target: { value: "70" } });
    next();
    await waitFor(() => expect(container.querySelectorAll(".auth-option").length).toBeGreaterThan(0));
    fireEvent.click(container.querySelectorAll(".auth-option")[0]);
    next();
    await waitFor(() => expect(container.querySelector('input[type="email"]')).toBeInTheDocument());
    fireEvent.change(container.querySelector('input[type="email"]') as HTMLElement, { target: { value: "alex@example.com" } });
    fireEvent.change(container.querySelector('input[type="password"]') as HTMLElement, { target: { value: "secret12" } });
    const planOptions = container.querySelectorAll(".auth-options .auth-option");
    fireEvent.click(planOptions[planOptions.length - 1]);
    submit();
    await waitFor(() => expect(onAuth).toHaveBeenCalledWith(
      expect.objectContaining({ id: "u2" }),
      "signup",
      expect.objectContaining({ generatePlan: false, answers: expect.objectContaining({ goal: expect.any(String) }) }),
    ));
  });
  });
});
