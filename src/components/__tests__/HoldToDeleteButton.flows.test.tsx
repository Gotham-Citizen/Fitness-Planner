import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HoldToDeleteButton } from "../atoms/HoldToDeleteButton/HoldToDeleteButton";

vi.mock("react-i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-i18next")>();
  return { ...actual, useTranslation: () => ({ t: (key: string) => key, i18n: {} }) };
});

let now = 1000;
let rafQueue: FrameRequestCallback[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  now = 1000;
  rafQueue = [];
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
    rafQueue.push(cb);
    return rafQueue.length;
  }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const flush = (time: number) => {
  const pending = rafQueue;
  rafQueue = [];
  for (const cb of pending) cb(time);
};

describe("HoldToDeleteButton flows", () => {
  it("captures the pointer and cancels a matching hold", () => {
    const { container } = render(<HoldToDeleteButton onConfirm={vi.fn()} label="Delete" />);
    const button = container.querySelector("button") as HTMLButtonElement;
    const capture = vi.fn();
    button.setPointerCapture = capture;
    fireEvent.pointerDown(button, { button: 0, pointerId: 3 });
    expect(capture).toHaveBeenCalledWith(3);
    expect(button).toHaveAttribute("data-hold-phase", "holding");
    fireEvent.pointerCancel(button, { pointerId: 3 });
    expect(button).toHaveAttribute("data-hold-phase", "idle");
  });

  it("ignores release events while the confirm is completing", async () => {
    const onConfirm = vi.fn(async () => true);
    const { container } = render(
      <HoldToDeleteButton onConfirm={onConfirm} label="Delete" holdDuration={100} />,
    );
    const button = container.querySelector("button") as HTMLButtonElement;
    fireEvent.pointerDown(button, { button: 0, pointerId: 4 });
    act(() => flush(now + 200));
    await act(async () => { await Promise.resolve(); });
    expect(button).toHaveAttribute("data-hold-phase", "completing");
    fireEvent.pointerUp(button, { pointerId: 4 });
    fireEvent.pointerCancel(button, { pointerId: 4 });
    expect(button).toHaveAttribute("data-hold-phase", "completing");
    act(() => vi.advanceTimersByTime(500));
    expect(button).toHaveAttribute("data-hold-phase", "idle");
  });
});
