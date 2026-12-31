import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppShell } from "../templates";

import "../../utils/i18n";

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

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AppShell and planner controls", () => {
it("renders slots and dismisses the error toast", () => {
    const onDismissError = vi.fn();
    const { container, rerender } = render(
      <AppShell
        header={<header>Header</header>}
        body={<main>Body</main>}
        tabBar={<nav>Tabs</nav>}
        overlays={<div>Overlay</div>}
      />,
    );
    expect(container.querySelector(".app")).toBeInTheDocument();
    expect(container.querySelectorAll(".aura-layer")).toHaveLength(4);
    expect(screen.getByText("Header")).toBeInTheDocument();
    expect(container.querySelector(".error-toast")).toBeNull();

    rerender(
      <AppShell
        header={<header>Header</header>}
        error="Something failed"
        onDismissError={onDismissError}
        dismissErrorLabel="Close error"
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Something failed");
    fireEvent.click(screen.getByRole("button", { name: "Close error" }));
    expect(onDismissError).toHaveBeenCalled();
  });
  });
