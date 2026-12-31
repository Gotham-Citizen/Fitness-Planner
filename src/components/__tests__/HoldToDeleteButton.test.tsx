import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HoldToDeleteButton } from "../atoms/HoldToDeleteButton/HoldToDeleteButton";

vi.mock("react-i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-i18next")>();
  return { ...actual, useTranslation: () => ({ t: (key: string) => key, i18n: {} }) };
});

let now = 1000;
let rafQueue: Array<{ id: number; cb: FrameRequestCallback }> = [];
let rafId = 0;

beforeEach(() => {
  vi.useFakeTimers();
  now = 1000;
  rafQueue = [];
  rafId = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
    rafId += 1;
    rafQueue.push({ id: rafId, cb });
    return rafId;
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
  for (const { cb } of pending) cb(time);
};

describe("HoldToDeleteButton", () => {
  it("ignores secondary buttons, disabled/busy state and mismatched pointer ids", () => {
    const onConfirm = vi.fn();
    const { container, rerender } = render(
      <HoldToDeleteButton onConfirm={onConfirm} label="Delete" title="Hold" />,
    );
    const button = container.querySelector("button") as HTMLButtonElement;
    expect(button.textContent).toContain("Delete");
    expect(button).toHaveAttribute("title", "Hold");

    fireEvent.pointerDown(button, { button: 2, pointerId: 1 });
    expect(button).toHaveAttribute("data-hold-phase", "idle");

    fireEvent.pointerDown(button, { button: 0, pointerId: 1 });
    expect(button).toHaveAttribute("data-hold-phase", "holding");
    // A second press while holding is ignored.
    fireEvent.pointerDown(button, { button: 0, pointerId: 2 });
    fireEvent.pointerUp(button, { pointerId: 9 });
    fireEvent.pointerCancel(button, { pointerId: 9 });
    expect(button).toHaveAttribute("data-hold-phase", "holding");

    fireEvent.pointerUp(button, { pointerId: 1 });
    expect(button).toHaveAttribute("data-hold-phase", "idle");

    rerender(<HoldToDeleteButton onConfirm={onConfirm} label="Delete" disabled />);
    fireEvent.pointerDown(button, { button: 0, pointerId: 3 });
    expect(button).toHaveAttribute("data-hold-phase", "idle");
    rerender(<HoldToDeleteButton onConfirm={onConfirm} label="Delete" busy />);
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toBeDisabled();
    fireEvent.pointerDown(button, { button: 0, pointerId: 4 });
    expect(button).toHaveAttribute("data-hold-phase", "idle");
    rerender(
      <HoldToDeleteButton
        onConfirm={onConfirm}
        size="sm"
        variant="secondary"
        tone="plain"
        className="extra"
        type="submit"
        ariaLabel="Remove"
      >
        <span>Custom</span>
      </HoldToDeleteButton>,
    );
    expect(button).toHaveAttribute("type", "submit");
    expect(button).toHaveAttribute("aria-label", "Remove");
    expect(button.className).toContain("secondary-button");
    expect(button.className).toContain("sm");
    expect(button.className).toContain("plain");
    expect(button.className).toContain("extra");
    expect(button.textContent).toContain("Custom");
  });

  it("plays the hold through completion, announces half-way and resets after complete", async () => {
    let result: boolean | void = undefined;
    const onConfirm = vi.fn(async () => result);
    const { container } = render(
      <HoldToDeleteButton onConfirm={onConfirm} label="Delete" holdDuration={1000} />,
    );
    const button = container.querySelector("button") as HTMLButtonElement;
    const status = container.querySelector('[role="status"]') as HTMLElement;
    fireEvent.pointerDown(button, { button: 0, pointerId: 1, currentTarget: { setPointerCapture: vi.fn() } });
    expect(status).toHaveTextContent("a11y.holdStart");

    // Halfway updates the announcement and adds the shaking class.
    act(() => flush(now + 600));
    expect(status).toHaveTextContent("a11y.holdHalf");
    expect(button).toHaveClass("is-shaking");
    expect(rafQueue.length).toBe(1);

    // Reaching the end finishes and announces confirmation.
    act(() => flush(now + 1200));
    await act(async () => {
      await Promise.resolve();
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(status).toHaveTextContent("a11y.holdConfirmed");
    expect(button).toHaveAttribute("data-hold-phase", "completing");

    act(() => vi.advanceTimersByTime(500));
    expect(button).toHaveAttribute("data-hold-phase", "idle");
    expect(button.style.getPropertyValue("--hold-progress")).toBe("0");

    // Returning false rolls back to idle right away.
    result = false;
    fireEvent.pointerDown(button, { button: 0, pointerId: 5, currentTarget: { setPointerCapture: vi.fn() } });
    act(() => flush(now + 3000));
    await act(async () => {
      await Promise.resolve();
    });
    expect(button).toHaveAttribute("data-hold-phase", "idle");
    expect(status).not.toHaveTextContent("a11y.holdConfirmed");
  });

  it("rolls back a thrown confirm, animates an early release, and handles keyboard and blur", async () => {
    const onConfirm = vi.fn(() => {
      throw new Error("nope");
    });
    const { container } = render(
      <HoldToDeleteButton
        onConfirm={onConfirm}
        label="Delete"
        holdDuration={100}
        rollbackDuration={200}
        shakePx={6}
      />,
    );
    const button = container.querySelector("button") as HTMLButtonElement;
    expect(button.style.getPropertyValue("--hold-shake-px")).toBe("6px");

    // Early release with zero progress settles immediately.
    fireEvent.pointerDown(button, { button: 0, pointerId: 1, currentTarget: { setPointerCapture: vi.fn() } });
    fireEvent.pointerUp(button, { pointerId: 1 });
    expect(button).toHaveAttribute("data-hold-phase", "idle");

    // Release mid-hold animates the rollback to completion.
    fireEvent.pointerDown(button, { button: 0, pointerId: 2, currentTarget: { setPointerCapture: vi.fn() } });
    act(() => flush(now + 50));
    expect(button).toHaveAttribute("data-hold-phase", "holding");
    fireEvent.pointerUp(button, { pointerId: 2 });
    expect(button).toHaveAttribute("data-hold-phase", "rollback");
    act(() => flush(now + 100));
    act(() => flush(now + 1000));
    expect(button).toHaveAttribute("data-hold-phase", "idle");

    // Keyboard: repeated keys and other keys are ignored; Space starts and releases.
    fireEvent.keyDown(button, { key: "a" });
    fireEvent.keyDown(button, { key: " ", repeat: true });
    expect(button).toHaveAttribute("data-hold-phase", "idle");
    fireEvent.keyDown(button, { key: "Enter" });
    expect(button).toHaveAttribute("data-hold-phase", "holding");
    fireEvent.keyUp(button, { key: "a" });
    expect(button).toHaveAttribute("data-hold-phase", "holding");
    fireEvent.keyUp(button, { key: "Enter" });
    expect(button).toHaveAttribute("data-hold-phase", "idle");
    // Key up with no active hold is a no-op.
    fireEvent.keyUp(button, { key: " " });

    // Lost capture and blur stop a hold.
    fireEvent.pointerDown(button, { button: 0, pointerId: 3, currentTarget: { setPointerCapture: vi.fn() } });
    fireEvent(button, new Event("lostpointercapture", { bubbles: true }));
    expect(button).toHaveAttribute("data-hold-phase", "idle");
    fireEvent.pointerDown(button, { button: 0, pointerId: 4, currentTarget: { setPointerCapture: vi.fn() } });
    fireEvent.blur(button);
    expect(button).toHaveAttribute("data-hold-phase", "idle");
    // Lost capture without a hold is ignored.
    fireEvent(button, new Event("lostpointercapture", { bubbles: true }));

    // A throwing confirm rolls back and never reports success.
    fireEvent.pointerDown(button, { button: 0, pointerId: 6, currentTarget: { setPointerCapture: vi.fn() } });
    act(() => flush(now + 200));
    await act(async () => {
      await Promise.resolve();
    });
    expect(onConfirm).toHaveBeenCalled();
    expect(button).toHaveAttribute("data-hold-phase", "idle");

    // Pointer capture that throws is ignored and the hold still starts.
    fireEvent.pointerDown(button, {
      button: 0,
      pointerId: 7,
      currentTarget: {
        setPointerCapture: () => {
          throw new Error("capture failed");
        },
      },
    });
    expect(button).toHaveAttribute("data-hold-phase", "holding");
    fireEvent.contextMenu(button);
    fireEvent.pointerLeave(button, { pointerId: 7 });
    expect(button).toHaveAttribute("data-hold-phase", "idle");
  });

  it("handles missing native setPointerCapture and cancels frames on unmount", () => {
    const onConfirm = vi.fn();
    const { container, unmount } = render(
      <HoldToDeleteButton onConfirm={onConfirm} label="Delete" />,
    );
    const button = container.querySelector("button") as HTMLButtonElement;
    button.setPointerCapture = undefined as never;
    fireEvent.pointerDown(button, { button: 0, pointerId: 1 });
    expect(button).toHaveAttribute("data-hold-phase", "holding");
    const cancel = cancelAnimationFrame as unknown as ReturnType<typeof vi.fn>;
    cancel.mockClear();
    unmount();
    expect(cancel).toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("clears a null pointer id and ignores blur while idle", () => {
    const onConfirm = vi.fn();
    const { container } = render(
      <HoldToDeleteButton onConfirm={onConfirm} label="Delete" />,
    );
    const button = container.querySelector("button") as HTMLButtonElement;
    fireEvent.blur(button);
    expect(button).toHaveAttribute("data-hold-phase", "idle");

    fireEvent(button, new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    expect(button).toHaveAttribute("data-hold-phase", "holding");
    fireEvent(button, new MouseEvent("pointerup", { bubbles: true }));
    expect(button).toHaveAttribute("data-hold-phase", "idle");
  });
});
