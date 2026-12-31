import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PickBanner } from "../molecules";

import "../../utils/i18n";

vi.mock("../atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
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
}));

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

describe("PickBanner", () => {
it("shows the list name and calls done and cancel", () => {
    const onDone = vi.fn();
    const onCancel = vi.fn();
    render(<PickBanner listName="Push Day" exerciseCount={3} onDone={onDone} onCancel={onCancel} />);
    expect(document.querySelector(".pick-banner-name")).toHaveTextContent("Push Day");
    const buttons = document.querySelectorAll<HTMLButtonElement>(".pick-banner-actions button");
    fireEvent.click(buttons[0]);
    expect(onDone).toHaveBeenCalled();
    fireEvent.click(buttons[1]);
    expect(onCancel).toHaveBeenCalled();
  });
  });
