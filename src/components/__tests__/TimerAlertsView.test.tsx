import { act, cleanup,fireEvent, render, waitFor } from "@testing-library/react";
import type {  ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TimerAlertsView } from "../organisms";

import "../../utils/i18n";

const matchMediaMock = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

const reactProps = (el: Element): Record<string, (...args: never[]) => unknown> => {
  const key = Object.keys(el).find((name) => name.startsWith("__reactProps$"));
  return (el as unknown as Record<string, Record<string, (...args: never[]) => unknown>>)[key as string];
};

/** Waits until no unselected toggle is disabled, i.e. the save has finished. */
const waitForIdle = (container: HTMLElement) =>
  waitFor(() =>
    expect(container.querySelectorAll(".segmented-toggle-button:disabled:not(.is-selected)")).toHaveLength(0),
  );

const utilsMocks = vi.hoisted(() => ({
  decode: vi.fn(),
}));

const qrMocks = vi.hoisted(() => ({
  toDataURL: vi.fn(),
}));

const mediaQuery = (matches: boolean) => ({
  matches,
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

vi.mock("../../utils/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../utils/index")>();
  return {
    ...actual,
    decodeFriendCodeFromImage: (...args: unknown[]) => utilsMocks.decode(...args),
  };
});

vi.mock("qrcode", () => ({
  default: {
    toDataURL: (...args: unknown[]) => qrMocks.toDataURL(...args),
  },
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

describe("TimerAlertsView part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
  vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => { cb(0); return 0; }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("TimerAlertsView saving and repeated test guards", () => {
it("ignores picks while a save is in flight and repeated test clicks", async () => {
    vi.useFakeTimers();
    const pending: { resolve: () => void } = { resolve: () => {} };
    const onUpdateProfile = vi.fn(() => new Promise<void>((resolve) => { pending.resolve = resolve; }));
    const user = { id: "u1", timerSound: "bell", timerPlaySound: 1, timerVibrate: 1, timerFlash: 1 };
    const { container } = render(
      <TimerAlertsView user={user as never} onUpdateProfile={onUpdateProfile} onBack={vi.fn()} />,
    );
    const groups = container.querySelectorAll(".segmented-toggle");
    act(() => { reactProps(groups[0].querySelectorAll("button")[0]).onClick(); });
    expect(onUpdateProfile).not.toHaveBeenCalled();
    fireEvent.click(groups[0].querySelectorAll("button")[1]);
    act(() => { reactProps(groups[1].querySelectorAll("button")[1]).onClick(); });
    expect(onUpdateProfile).toHaveBeenCalledTimes(1);
    await act(async () => {
      pending.resolve();
      await Promise.resolve();
    });

    const testButton = container.querySelector(".account-edit-row button") as HTMLButtonElement;
    fireEvent.click(testButton);
    expect(document.querySelector(".rest-flash-overlay")).not.toBeNull();
    act(() => { reactProps(testButton).onClick(); });
    expect(document.querySelector(".rest-flash-overlay")).not.toBeNull();
    act(() => { vi.advanceTimersByTime(1300); });
    expect(document.querySelector(".rest-flash-overlay")).toBeNull();
  });

it("plays the test alert without vibration or flash", () => {
    const user = { id: "u2", timerSound: "bell", timerPlaySound: 1, timerVibrate: 0, timerFlash: 0 };
    const { container } = render(
      <TimerAlertsView user={user as never} onUpdateProfile={vi.fn(async () => undefined)} onBack={vi.fn()} />,
    );
    const testButton = container.querySelector(".account-edit-row button") as HTMLButtonElement;
    fireEvent.click(testButton);
    expect(document.querySelector(".rest-flash-overlay")).toBeNull();
    expect(testButton).not.toBeDisabled();
  });
  });
});

describe("TimerAlertsView part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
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
  Reflect.deleteProperty(navigator, "clipboard");
});

  describe("TimerAlertsView and SoundPickerSheet", () => {
const user = {
    id: "u1",
    timerSound: "bell",
    timerPlaySound: 1,
    timerVibrate: 1,
    timerFlash: 1,
  };

it("saves toggles, shows failures and plays the test alert", async () => {
    const onUpdateProfile = vi.fn(async () => undefined);
    const onBack = vi.fn();
    const vibrate = vi.fn();
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
    const { container } = render(
      <TimerAlertsView user={user as never} onUpdateProfile={onUpdateProfile} onBack={onBack} />,
    );
    const groups = container.querySelectorAll(".segmented-toggle");
    expect(groups).toHaveLength(3);
    fireEvent.click(groups[0].querySelectorAll("button")[1]);
    await waitFor(() => expect(onUpdateProfile).toHaveBeenLastCalledWith({ timerPlaySound: 0 }));
    await waitForIdle(container);
    fireEvent.click(groups[1].querySelectorAll("button")[1]);
    await waitFor(() => expect(onUpdateProfile).toHaveBeenLastCalledWith({ timerVibrate: 0 }));
    await waitForIdle(container);

    onUpdateProfile.mockRejectedValueOnce(new Error("timeout"));
    fireEvent.click(groups[2].querySelectorAll("button")[1]);
    await waitFor(() =>
      expect(container.querySelector(".account-inline-error")).toHaveTextContent("timeout"),
    );
    await waitForIdle(container);

    onUpdateProfile.mockRejectedValueOnce(null);
    fireEvent.click(groups[2].querySelectorAll("button")[1]);
    await waitFor(() =>
      expect(container.querySelector(".account-inline-error")).not.toHaveTextContent("timeout"),
    );
    await waitForIdle(container);

    vi.useFakeTimers();
    const testButton = container.querySelector(".account-edit-row button") as HTMLButtonElement;
    fireEvent.click(testButton);
    expect(document.querySelector(".rest-flash-overlay")).toBeInTheDocument();
    expect(testButton).toBeDisabled();
    fireEvent.click(testButton);
    expect(vibrate).toHaveBeenCalledWith([200, 100, 200]);
    act(() => vi.advanceTimersByTime(1300));
    expect(document.querySelector(".rest-flash-overlay")).toBeNull();
    expect(testButton).not.toBeDisabled();
    fireEvent.click(container.querySelector(".balance-back") as HTMLElement);
    expect(onBack).toHaveBeenCalled();
  });

it("handles legacy sound, missing user and the sound sheet", async () => {
    const onUpdateProfile = vi.fn(async () => undefined);
    const { container, rerender, unmount } = render(
      <TimerAlertsView user={{ id: "u2", timerSound: "off" } as never} onUpdateProfile={onUpdateProfile} onBack={vi.fn()} />,
    );
    expect(container.querySelector(".account-card")).toBeInTheDocument();
    rerender(<TimerAlertsView user={null} onUpdateProfile={onUpdateProfile} onBack={vi.fn()} />);
    expect(container.querySelector(".account-value")).toBeInTheDocument();

    unmount();
    const opened = render(
      <TimerAlertsView user={user as never} onUpdateProfile={onUpdateProfile} onBack={vi.fn()} />,
    );
    fireEvent.click(opened.container.querySelector(".account-row-expand") as HTMLElement);
    const sheet = document.querySelector(".sheet") as HTMLElement;
    expect(sheet).toBeInTheDocument();
    expect(sheet.querySelectorAll(".menu-item")).toHaveLength(3);
    fireEvent.click(sheet.querySelectorAll(".menu-item")[0]);
    await waitFor(() => expect(onUpdateProfile).toHaveBeenCalledWith({ timerSound: "beep" }));
    expect(document.querySelector(".sheet")).toBeNull();
    await waitForIdle(opened.container);

    fireEvent.click(opened.container.querySelector(".account-row-expand") as HTMLElement);
    const current = document.querySelector(".sheet .menu-item.is-active") as HTMLElement;
    fireEvent.click(current);
    expect(document.querySelector(".sheet")).toBeNull();
    expect(onUpdateProfile).toHaveBeenCalledTimes(1);

    fireEvent.click(opened.container.querySelector(".account-row-expand") as HTMLElement);
    const second = document.querySelectorAll(".sheet .menu-item")[1] as HTMLElement;
    fireEvent.click(second);
    await waitFor(() => expect(onUpdateProfile).toHaveBeenCalledWith({ timerSound: "chime" }));

    fireEvent.click(opened.container.querySelector(".account-row-expand") as HTMLElement);
    fireEvent.click(document.querySelector(".sheet-overlay") as HTMLElement);
    expect(document.querySelector(".sheet")).toBeNull();
  });
  });
});

describe("TimerAlertsView part 3", () => {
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

  describe("TimerAlertsView branches", () => {
it("handles play-sound off, vibrate off and picking the current value", async () => {
    const onUpdateProfile = vi.fn(async () => undefined);
    const { container, rerender } = render(
      <TimerAlertsView
        user={{ id: "u1", timerSound: "bell", timerPlaySound: 0, timerVibrate: 0, timerFlash: 0 } as never}
        onUpdateProfile={onUpdateProfile}
        onBack={vi.fn()}
      />,
    );
    const groups = container.querySelectorAll(".segmented-toggle");
    fireEvent.click(groups[0].querySelectorAll("button")[1] as HTMLElement);
    expect(onUpdateProfile).not.toHaveBeenCalled();
    fireEvent.click(groups[1].querySelectorAll("button")[1] as HTMLElement);
    expect(onUpdateProfile).not.toHaveBeenCalled();

    rerender(
      <TimerAlertsView
        user={{ id: "u2", timerSound: "bell", timerPlaySound: 1, timerVibrate: 1, timerFlash: 0 } as never}
        onUpdateProfile={onUpdateProfile}
        onBack={vi.fn()}
      />,
    );
    expect(container.querySelector(".rest-flash-overlay")).toBeNull();
  });
  });
});
