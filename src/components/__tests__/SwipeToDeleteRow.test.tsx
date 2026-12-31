import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SwipeToDeleteRow } from "../molecules";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("SwipeToDeleteRow state classes", () => {
it("toggles swiping, open and busy classes and the action tab index", () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    const onDelete = vi.fn(() => new Promise<boolean>(() => {}));
    render(
      <SwipeToDeleteRow deleteLabel="Delete" onDelete={onDelete}>
        <span>Row content</span>
      </SwipeToDeleteRow>,
    );
    const row = document.querySelector(".swipe-row") as HTMLElement;
    const content = document.querySelector(".swipe-row-content") as HTMLElement;
    const action = screen.getByRole("button", { name: "Delete" });
    expect(action).toHaveAttribute("tabindex", "-1");

    fireEvent.pointerDown(content, { pointerId: 1, button: 0, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(content, { pointerId: 1, clientX: 250, clientY: 105 });
    expect(row).toHaveClass("is-swiping");
    fireEvent.pointerUp(content, { pointerId: 1 });
    expect(row).not.toHaveClass("is-swiping");
    expect(row).toHaveClass("is-open");
    expect(action).toHaveAttribute("tabindex", "0");

    fireEvent.click(action);
    expect(row).toHaveClass("is-busy");
    expect(action).toBeDisabled();
  });
  });
