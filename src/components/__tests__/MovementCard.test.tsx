import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MovementCard } from "../molecules";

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

const exercises = [
  { id: "1", name: "Bench Press", equipment: "barbell", gif_url: "https://cdn.example/bench.gif" },
  { id: "2", name: "Push Up", equipment: "bodyweight" },
] as never;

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

describe("MovementCard", () => {
it("selects, saves and reflects added state", () => {
    const onSelect = vi.fn();
    const onSave = vi.fn();
    const { rerender } = render(<MovementCard exercise={exercises[0]} onSelect={onSelect} onSave={onSave} quickAddActive isAdded={false} />);
    fireEvent.click(document.querySelector(".movement-card-open") as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith(exercises[0]);
    fireEvent.click(document.querySelector(".movement-card-add") as HTMLElement);
    expect(onSave).toHaveBeenCalledWith(exercises[0]);

    rerender(<MovementCard exercise={exercises[0]} onSelect={onSelect} onSave={onSave} quickAddActive isAdded lang="zh" />);
    expect(document.querySelector(".movement-card-add")).toHaveClass("is-added");
    expect(document.querySelector(".movement-card-add")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(document.querySelector(".movement-card-add") as HTMLElement);
    expect(onSave).toHaveBeenCalledTimes(2);
  });

it("shows the placeholder when there is no media and hides add without onSave", () => {
    render(<MovementCard exercise={exercises[1]} onSelect={vi.fn()} entryIndex={2} />);
    expect(document.querySelector(".movement-card-placeholder")).toBeInTheDocument();
    expect(document.querySelector(".movement-card-add")).toBeNull();
  });
  });
